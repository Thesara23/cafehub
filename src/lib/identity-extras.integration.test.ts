import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { renderToStaticMarkup } from "react-dom/server";
import { PrismaClient } from "@prisma/client";
import { requireTestDatabase } from "./environment";

const outbox = vi.hoisted(() => [] as { kind: "verify" | "reset" | "delete"; email: string; token: string }[]);
const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("./identity/email-sender", () => ({ createEmailSender: () => ({
  sendVerification: async (message: { email: string; token: string }) => { outbox.push({ kind: "verify", ...message }); },
  sendPasswordReset: async (message: { email: string; token: string }) => { outbox.push({ kind: "reset", ...message }); },
  sendAccountDeletion: async (message: { email: string; token: string }) => { outbox.push({ kind: "delete", ...message }); },
}) }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (name: string) => jar.has(name) ? { value: jar.get(name) } : undefined, set: (name: string, value: string) => jar.set(name, value), delete: (name: string) => jar.delete(name) }) }));

requireTestDatabase();
import { GET as getPreferences, PATCH as patchPreferences } from "../app/api/account/preferences/route";
import { GET as getExport } from "../app/api/account/export/route";
import { POST as requestDeletion } from "../app/api/account/delete/request/route";
import { POST as confirmDeletion } from "../app/api/account/delete/confirm/route";
import { POST as login } from "../app/api/auth/login/route";
import { POST as verifyTwoFactor } from "../app/api/auth/two-factor/verify/route";
import { POST as linkGoogle } from "../app/api/account/google/link/route";
import { createSessionToken, currentUser } from "./auth";
import { createIdentityExtrasService } from "./identity/extras-service";
import { GET as googleCallback } from "../app/api/auth/google/callback/route";
import { POST as completeGoogleSignup } from "../app/api/auth/google/signup/route";
import ConfirmAccountDeletionPage from "../app/delete-account/confirm/page";
import { createGoogleOAuthService, googleOAuthConfig, googleOAuthService } from "./identity/google-oauth";
import { encodeBase32, encryptIdentitySecret, hashOpaqueToken, hashPassword, totpCode } from "./identity/crypto";

const db = new PrismaClient();
const localPassword = "CafeHub-local-password-2035";
const email = () => `${randomBytes(8).toString("hex")}@phase2b.test`;
const auth = (token: string) => ({ authorization: `Bearer ${token}` });
const request = (path: string, body?: unknown, token?: string, method = "POST") => new Request(`http://localhost:3000${path}`, {
  method,
  headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...(token ? auth(token) : {}) },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

async function createUser(name = "Phase 2B user", account = email(), password: string | null = localPassword) {
  return db.user.create({ data: { name, email: account, passwordHash: password ? await hashPassword(password) : null } });
}

function signedToken(claims: Record<string, unknown>, privateKey: ReturnType<typeof generateKeyPairSync>["privateKey"]) {
  const enc = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const input = `${enc({ alg: "RS256", kid: "phase2b-test-key" })}.${enc(claims)}`;
  return `${input}.${sign("RSA-SHA256", Buffer.from(input), privateKey).toString("base64url")}`;
}

function googleFixture(now = Date.now()) {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: "jwk" }), kid: "phase2b-test-key", alg: "RS256", use: "sig" };
  const tokenEndpoint = "https://mock.google/token";
  const jwksEndpoint = "https://mock.google/jwks";
  let idToken = "";
  let jwksRequests = 0;
  const fetcher: typeof fetch = async input => {
    if (String(input) === tokenEndpoint) return new Response(JSON.stringify({ id_token: idToken }), { status: 200 });
    if (String(input) === jwksEndpoint) { jwksRequests++; return new Response(JSON.stringify({ keys: [jwk] }), { status: 200 }); }
    throw new Error("Unexpected test endpoint");
  };
  return {
    fetcher,
    tokenEndpoint,
    jwksEndpoint,
    jwksRequestCount: () => jwksRequests,
    service: createGoogleOAuthService({ fetcher, tokenEndpoint, jwksEndpoint, now: () => now, verifyMode: "jwks" }),
    setClaims(claims: Record<string, unknown>) { idToken = signedToken(claims, privateKey); },
    tamperSignature() { const parts = idToken.split("."); parts[2] = `${parts[2][0] === "A" ? "B" : "A"}${parts[2].slice(1)}`; idToken = parts.join("."); },
    defaults: (nonce: string, overrides: Record<string, unknown> = {}) => ({ iss: "https://accounts.google.com", aud: "cafehub-phase2b-test-client", exp: Math.floor(now / 1000) + 300, iat: Math.floor(now / 1000), nonce, sub: randomBytes(12).toString("hex"), email: email(), email_verified: true, name: "Google Test", ...overrides }),
  };
}

function tokenInfoFixture(now = Date.now()) {
  const tokenEndpoint = "https://mock.google/token";
  const tokenInfoEndpoint = "https://oauth2.googleapis.com/tokeninfo";
  let responseStatus = 200;
  let responseBody: unknown = {};
  let fetchError: unknown;
  let lastRequestUrl = "";
  const idToken = "mock-id-token-sensitive-value";
  const fetcher: typeof fetch = async (input, init) => {
    if (String(input) === tokenEndpoint) return new Response(JSON.stringify({ id_token: idToken }), { status: 200 });
    const requestUrl = new URL(String(input));
    if (`${requestUrl.origin}${requestUrl.pathname}` !== tokenInfoEndpoint) throw new Error("Unexpected test endpoint");
    lastRequestUrl = requestUrl.toString();
    if (fetchError) throw fetchError;
    if (init?.method !== "GET" || init.cache !== "no-store" || !init.signal) throw new Error("Tokeninfo request options were not safe");
    return new Response(JSON.stringify(responseBody), { status: responseStatus });
  };
  return {
    service: createGoogleOAuthService({ fetcher, tokenEndpoint, now: () => now, verifyMode: "tokeninfo" }),
    setResponse(body: unknown, status = 200) { responseBody = body; responseStatus = status; fetchError = undefined; },
    setFetchError(error: unknown) { fetchError = error; },
    requestUrl: () => lastRequestUrl,
    nowSeconds: () => Math.floor(now / 1000),
    defaults: (nonce: string, overrides: Record<string, unknown> = {}) => ({ iss: "https://accounts.google.com", aud: "cafehub-phase2b-test-client", exp: String(Math.floor(now / 1000) + 300), iat: String(Math.floor(now / 1000)), nonce, sub: randomBytes(12).toString("hex"), email: email(), email_verified: "true", name: "Google Tokeninfo Test", ...overrides }),
  };
}

async function beginGoogleFlow(service: ReturnType<typeof createGoogleOAuthService>, purpose: "SIGN_IN" | "LINK" = "SIGN_IN", userId: string | null = null) {
  const url = new URL(await service.start(purpose, userId));
  return { state: url.searchParams.get("state")!, nonce: url.searchParams.get("nonce")!, url };
}

async function enableTwoFactorDirect(userId: string, secret = encodeBase32(randomBytes(20))) {
  const counter = Math.floor(Date.now() / 30_000) - 1;
  await db.user.update({ where: { id: userId }, data: { twoFactorEnabledAt: new Date(), totpSecretEncrypted: encryptIdentitySecret(secret), lastTotpCounter: counter } });
  return { secret, counter };
}

beforeEach(async () => {
  vi.restoreAllMocks();
  outbox.length = 0;
  jar.clear();
  await db.authRateLimit.deleteMany();
  vi.stubEnv("GOOGLE_CLIENT_ID", "cafehub-phase2b-test-client");
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "test-only-google-secret");
  vi.stubEnv("GOOGLE_REDIRECT_URI", "http://localhost:3000/api/auth/google/callback");
  vi.stubEnv("CAFEHUB_IDENTITY_ENCRYPTION_KEY", randomBytes(32).toString("base64"));
});
afterAll(async () => { vi.unstubAllEnvs(); await db.$disconnect(); });

describe("Phase 2B Google OAuth", () => {
  it("creates no Google account before the requested role is selected", async () => {
    const fixture = tokenInfoFixture();
    const flow = await beginGoogleFlow(fixture.service);
    const account = email();
    fixture.setResponse(fixture.defaults(flow.nonce, { email: account, email_verified: "true" }));
    const pending = await fixture.service.complete("authorization-code-test", flow.state);
    expect(pending.purpose).toBe("SIGN_UP");
    expect(await db.user.findUnique({ where: { email: account } })).toBeNull();
    if (pending.purpose !== "SIGN_UP") throw new Error("Expected a pending Google sign-up.");
    const user = await fixture.service.completeSignup(pending.pendingToken, "CAFE_OWNER");
    expect(user).toMatchObject({ email: account, emailVerifiedAt: expect.any(Date), approvalStatus: "PENDING" });
    expect(await db.accountApplication.findUnique({ where: { userId: user.id } })).toMatchObject({ requestedRole: "CAFE_OWNER", status: "PENDING" });
    expect(await db.googleIdentity.count({ where: { userId: user.id } })).toBe(1);
  });

  it("uses state and PKCE, rejects a state mismatch, and validates Google signature, issuer, audience, expiry and nonce", async () => {
    const fixture = googleFixture();
    const flow = await beginGoogleFlow(fixture.service);
    expect(flow.url.searchParams.get("response_type")).toBe("code");
    expect(flow.url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(flow.url.searchParams.get("code_challenge")).toBeTruthy();
    const stateRow = await db.oAuthTransaction.findUniqueOrThrow({ where: { stateHash: hashOpaqueToken(flow.state) } });
    expect(stateRow.codeVerifierEncrypted).not.toContain(flow.url.searchParams.get("code_challenge"));
    await expect(fixture.service.complete("authorization-code-test", "A".repeat(43))).rejects.toMatchObject({ code: "INVALID_STATE" });

    const invalidCases = [
      { reason: "nonce", claims: (nonce: string) => fixture.defaults(nonce, { nonce: "wrong-nonce" }) },
      { reason: "expiry", claims: (nonce: string) => fixture.defaults(nonce, { exp: Math.floor(Date.now() / 1000) - 1 }) },
      { reason: "audience", claims: (nonce: string) => fixture.defaults(nonce, { aud: "another-client" }) },
      { reason: "issuer", claims: (nonce: string) => fixture.defaults(nonce, { iss: "https://attacker.example" }) },
    ];
    for (const invalid of invalidCases) {
      const currentFlow = await beginGoogleFlow(fixture.service);
      fixture.setClaims(invalid.claims(currentFlow.nonce));
      const outcome = await fixture.service.complete("authorization-code-test", currentFlow.state).then(() => "accepted", error => (error as { code?: string }).code ?? "unexpected-error");
      expect(outcome, `invalid ${invalid.reason} must be rejected`).toBe("INVALID_ID_TOKEN");
    }
    const tamperedFlow = await beginGoogleFlow(fixture.service);
    fixture.setClaims(fixture.defaults(tamperedFlow.nonce));
    fixture.tamperSignature();
    await expect(fixture.service.complete("authorization-code-test", tamperedFlow.state)).rejects.toMatchObject({ code: "INVALID_ID_TOKEN" });
  });

  it("creates unverified Google users as unverified and never auto-links matching password accounts", async () => {
    const fixture = googleFixture();
    const flow = await beginGoogleFlow(fixture.service);
    const unverifiedEmail = email();
    fixture.setClaims(fixture.defaults(flow.nonce, { email: unverifiedEmail, email_verified: false }));
    const result = await fixture.service.complete("authorization-code-test", flow.state);
    expect(result.user.emailVerifiedAt).toBeNull();
    if (result.purpose !== "SIGN_UP") throw new Error("Expected a pending Google sign-up.");
    const unverifiedUser = await fixture.service.completeSignup(result.pendingToken, "CUSTOMER");
    expect(unverifiedUser.emailVerifiedAt).toBeNull();
    await expect(fixture.service.completeSignup(result.pendingToken, "CUSTOMER")).rejects.toMatchObject({ code: "PENDING_SIGNUP_INVALID" });
    await expect(fixture.service.complete("authorization-code-test", flow.state)).rejects.toMatchObject({ code: "INVALID_STATE" });

    const account = await createUser("Existing password account");
    const secondFlow = await beginGoogleFlow(fixture.service);
    fixture.setClaims(fixture.defaults(secondFlow.nonce, { email: account.email }));
    await expect(fixture.service.complete("authorization-code-test", secondFlow.state)).rejects.toMatchObject({ code: "ACCOUNT_LINK_REQUIRED" });
    expect(await db.googleIdentity.count({ where: { userId: account.id } })).toBe(0);
  });

  it("requires password re-entry to link and rejects a provider identity linked to another user", async () => {
    const first = await createUser("Linked account");
    const second = await createUser("Account trying to link");
    const token = await createSessionToken(second.id);
    const denied = await linkGoogle(request("/api/account/google/link", { password: "wrong-password" }, token));
    expect(denied.status).toBe(401);
    const allowed = await linkGoogle(request("/api/account/google/link", { password: localPassword }, token));
    expect(allowed.status).toBe(200);
    const allowedUrl = new URL((await allowed.json()).url);
    expect(allowedUrl.toString()).toContain("accounts.google.com/o/oauth2/v2/auth");
    const linkFixture = googleFixture();
    linkFixture.setClaims(linkFixture.defaults(allowedUrl.searchParams.get("nonce")!, { email: second.email }));
    const linked = await linkFixture.service.complete("authorization-code-test", allowedUrl.searchParams.get("state")!, second.id);
    expect(linked.purpose).toBe("LINK");
    expect(await db.googleIdentity.count({ where: { userId: second.id } })).toBe(1);

    const subject = randomBytes(16).toString("hex");
    await db.googleIdentity.create({ data: { userId: first.id, subject, email: first.email } });
    const third = await createUser("Third account");
    const fixture = googleFixture();
    const flow = await beginGoogleFlow(fixture.service, "LINK", third.id);
    fixture.setClaims(fixture.defaults(flow.nonce, { sub: subject, email: third.email }));
    await expect(fixture.service.complete("authorization-code-test", flow.state, third.id)).rejects.toMatchObject({ code: "IDENTITY_ALREADY_LINKED" });
  });

  it("Google signup callback waits for role choice, then creates a pending user and session", async () => {
    const fixture = googleFixture();
    const flow = await beginGoogleFlow(fixture.service);
    const accountEmail = email();
    fixture.setClaims(fixture.defaults(flow.nonce, { email: accountEmail, name: "New Google Visitor" }));
    vi.spyOn(googleOAuthService, "complete").mockImplementation(fixture.service.complete);
    const response = await googleCallback(request(`/api/auth/google/callback?code=authorization-code-test&state=${flow.state}`, undefined, undefined, "GET"));
    expect(response.status).toBe(303);
    expect(new URL(response.headers.get("location")!).pathname).toBe("/register");
    expect(new URL(response.headers.get("location")!).searchParams.get("google")).toBe("choose-role");
    expect(await db.user.findUnique({ where: { email: accountEmail } })).toBeNull();
    expect(await db.authSession.count({ where: { user: { is: { email: accountEmail } } } })).toBe(0);
    const pendingToken = jar.get("cafehub_pending_google_signup");
    expect(pendingToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const finish = new Request("http://localhost:3000/api/auth/google/signup", { method: "POST", headers: { "content-type": "application/json", cookie: `cafehub_pending_google_signup=${pendingToken}` }, body: JSON.stringify({ requestedRole: "CUSTOMER" }) });
    const completed = await completeGoogleSignup(finish);
    expect(completed.status).toBe(202);
    const user = await db.user.findUniqueOrThrow({ where: { email: accountEmail } });
    expect(user.name).toBe("New Google Visitor");
    expect(user.emailVerifiedAt).not.toBeNull();
    expect(user.passwordHash?.startsWith("!google$")).toBe(true);
    expect(user.approvalStatus).toBe("PENDING");
    expect(await db.accountApplication.findUnique({ where: { userId: user.id } })).toMatchObject({ requestedRole: "CUSTOMER", status: "PENDING" });
    expect(await currentUser()).toMatchObject({ id: user.id });
    expect(await db.authSession.count({ where: { userId: user.id } })).toBe(1);
    expect((await login(request("/api/auth/login", { email: accountEmail, password: user.passwordHash }))).status).toBe(401);
  });

  it("Google callback refuses an existing password email without creating a user or session", async () => {
    const account = await createUser();
    const fixture = googleFixture();
    const flow = await beginGoogleFlow(fixture.service);
    fixture.setClaims(fixture.defaults(flow.nonce, { email: account.email }));
    vi.spyOn(googleOAuthService, "complete").mockImplementation(fixture.service.complete);
    const response = await googleCallback(request(`/api/auth/google/callback?code=authorization-code-test&state=${flow.state}`, undefined, undefined, "GET"));
    expect(response.status).toBe(303);
    expect(new URL(response.headers.get("location")!).searchParams.get("google")).toBe("account-link-required");
    expect(await db.user.count({ where: { email: account.email } })).toBe(1);
    expect(await db.authSession.count({ where: { userId: account.id } })).toBe(0);
    expect(await currentUser()).toBeNull();
  });

  it("Google callback signs in a linked user without duplicating the account", async () => {
    const account = await createUser();
    const subject = randomBytes(16).toString("hex");
    await db.googleIdentity.create({ data: { userId: account.id, subject, email: account.email } });
    const fixture = googleFixture();
    const flow = await beginGoogleFlow(fixture.service);
    fixture.setClaims(fixture.defaults(flow.nonce, { sub: subject, email: account.email }));
    vi.spyOn(googleOAuthService, "complete").mockImplementation(fixture.service.complete);
    const response = await googleCallback(request(`/api/auth/google/callback?code=authorization-code-test&state=${flow.state}`, undefined, undefined, "GET"));
    expect(new URL(response.headers.get("location")!).pathname).toBe("/account");
    expect(await currentUser()).toMatchObject({ id: account.id });
    expect(await db.user.count({ where: { email: account.email } })).toBe(1);
  });

  it("Google cancellation returns neutral feedback without a session", async () => {
    const response = await googleCallback(request("/api/auth/google/callback?error=access_denied", undefined, undefined, "GET"));
    expect(response.status).toBe(303);
    expect(new URL(response.headers.get("location")!).searchParams.get("google")).toBe("cancelled");
    expect(await currentUser()).toBeNull();
  });

  it("keeps Google sign-in disabled when configuration contains placeholders", () => {
    expect(googleOAuthConfig({ NODE_ENV: "development", GOOGLE_CLIENT_ID: "replace-with-id", GOOGLE_CLIENT_SECRET: "replace-with-secret", CAFEHUB_IDENTITY_ENCRYPTION_KEY: randomBytes(32).toString("base64") })).toBeNull();
  });

  it("accepts valid tokeninfo claims and never logs the request URL, token, or response body", async () => {
    vi.stubEnv("GOOGLE_ID_TOKEN_VERIFY_MODE", "tokeninfo");
    const fixture = tokenInfoFixture();
    const flow = await beginGoogleFlow(fixture.service);
    fixture.setResponse(fixture.defaults(flow.nonce, { name: "tokeninfo-body-sentinel" }));
    const logger = vi.spyOn(console, "info").mockImplementation(() => undefined);

    const result = await fixture.service.complete("authorization-code-test", flow.state);

    expect(result.user.emailVerifiedAt).not.toBeNull();
    expect(new URL(fixture.requestUrl()).searchParams.get("id_token")).toBe("mock-id-token-sensitive-value");
    const logged = JSON.stringify(logger.mock.calls);
    expect(logged).not.toContain(fixture.requestUrl());
    expect(logged).not.toContain("mock-id-token-sensitive-value");
    expect(logged).not.toContain("tokeninfo-body-sentinel");
  });

  it.each([400, 401])("rejects tokeninfo HTTP %i without exposing token or response body", async status => {
    vi.stubEnv("GOOGLE_ID_TOKEN_VERIFY_MODE", "tokeninfo");
    const fixture = tokenInfoFixture();
    const flow = await beginGoogleFlow(fixture.service);
    fixture.setResponse({ error_description: "tokeninfo-body-must-not-be-logged" }, status);
    const logger = vi.spyOn(console, "info").mockImplementation(() => undefined);

    const failure = await fixture.service.complete("authorization-code-test", flow.state).then(() => null, error => error);

    expect(failure).toMatchObject({ code: "INVALID_ID_TOKEN" });
    expect(String(failure)).not.toContain("mock-id-token-sensitive-value");
    expect(String(failure)).not.toContain("tokeninfo-body-must-not-be-logged");
    const logged = JSON.stringify(logger.mock.calls);
    expect(logged).not.toContain(fixture.requestUrl());
    expect(logged).not.toContain("mock-id-token-sensitive-value");
    expect(logged).not.toContain("tokeninfo-body-must-not-be-logged");
    expect(logger).toHaveBeenCalledWith("[google-id-token] tokeninfo", JSON.stringify({ status }));
  });

  it("rejects a tokeninfo error response", async () => {
    const fixture = tokenInfoFixture();
    const flow = await beginGoogleFlow(fixture.service);
    fixture.setResponse({ error: "invalid_token", error_description: "must not be surfaced" });
    await expect(fixture.service.complete("authorization-code-test", flow.state)).rejects.toMatchObject({ code: "INVALID_ID_TOKEN" });
  });

  it.each([
    { reason: "audience", override: { aud: "another-client" } },
    { reason: "issuer", override: { iss: "https://attacker.example" } },
    { reason: "expiry", override: { exp: "1" } },
    { reason: "nonce", override: { nonce: "different-nonce" } },
    { reason: "authorized party", override: { azp: "another-client" } },
    { reason: "future issued-at", override: { iat: "future-sentinel" } },
  ])("rejects tokeninfo claims with wrong $reason", async ({ override }) => {
    const fixture = tokenInfoFixture();
    const flow = await beginGoogleFlow(fixture.service);
    const claims = override.iat === "future-sentinel" ? { ...override, iat: String(fixture.nowSeconds() + 61) } : override;
    fixture.setResponse(fixture.defaults(flow.nonce, claims));
    await expect(fixture.service.complete("authorization-code-test", flow.state)).rejects.toMatchObject({ code: "INVALID_ID_TOKEN" });
  });

  it("maps tokeninfo timeouts to INVALID_ID_TOKEN", async () => {
    const fixture = tokenInfoFixture();
    const flow = await beginGoogleFlow(fixture.service);
    fixture.setFetchError(new DOMException("request timed out", "AbortError"));
    await expect(fixture.service.complete("authorization-code-test", flow.state)).rejects.toMatchObject({ code: "INVALID_ID_TOKEN" });
  });

  it("preserves the unverified-account rule for tokeninfo claims", async () => {
    const fixture = tokenInfoFixture();
    const flow = await beginGoogleFlow(fixture.service);
    const accountEmail = email();
    fixture.setResponse(fixture.defaults(flow.nonce, { email: accountEmail, email_verified: "false" }));
    const result = await fixture.service.complete("authorization-code-test", flow.state);
    expect(result.user.email).toBe(accountEmail);
    expect(result.user.emailVerifiedAt).toBeNull();
  });

  it("selects JwksVerifier when GOOGLE_ID_TOKEN_VERIFY_MODE is jwks", async () => {
    vi.stubEnv("GOOGLE_ID_TOKEN_VERIFY_MODE", "jwks");
    const fixture = googleFixture();
    const service = createGoogleOAuthService({ fetcher: fixture.fetcher, tokenEndpoint: fixture.tokenEndpoint, jwksEndpoint: fixture.jwksEndpoint });
    const flow = await beginGoogleFlow(service);
    fixture.setClaims(fixture.defaults(flow.nonce));
    await service.complete("authorization-code-test", flow.state);
    expect(fixture.jwksRequestCount()).toBe(1);
  });
});

describe("Phase 2B two-factor authentication", () => {
  it("shows setup secret once, creates ten hashed recovery codes, and requires password plus a new TOTP to disable", async () => {
    const account = await createUser("TOTP setup");
    let time = Date.now();
    const service = createIdentityExtrasService({ now: () => new Date(time) });
    const setup = await service.setupTwoFactor(account.id);
    expect(setup.otpauthUri).toContain(`secret=${setup.secret}`);
    const enableCode = totpCode(setup.secret, Math.floor(time / 30_000));
    const codes = await service.confirmTwoFactor(account.id, enableCode);
    expect(codes).toHaveLength(10);
    const stored = await db.twoFactorRecoveryCode.findMany({ where: { userId: account.id } });
    expect(stored).toHaveLength(10);
    expect(stored.every(row => codes.every(code => row.codeHash !== code))).toBe(true);
    expect(stored.every(row => /^[a-f0-9]{64}$/.test(row.codeHash))).toBe(true);
    await expect(service.disableTwoFactor(account.id, "wrong-password", "000000")).rejects.toMatchObject({ code: "INVALID_PASSWORD" });
    time += 30_000;
    await expect(service.disableTwoFactor(account.id, localPassword, "wrong-code")).rejects.toMatchObject({ code: "INVALID_CODE" });
    await service.disableTwoFactor(account.id, localPassword, totpCode(setup.secret, Math.floor(time / 30_000)));
    expect((await db.user.findUniqueOrThrow({ where: { id: account.id } })).twoFactorEnabledAt).toBeNull();
  });

  it("requires the second step, rejects wrong and replayed TOTP codes, and does not accept pending tokens as sessions", async () => {
    const account = await createUser("TOTP login");
    const tokenData = await enableTwoFactorDirect(account.id);
    const loginResponse = await login(request("/api/auth/login", { email: account.email, password: localPassword }));
    const pending = await loginResponse.json();
    expect(loginResponse.status).toBe(202);
    expect(pending).toEqual({ twoFactorRequired: true, pendingToken: expect.any(String) });
    const protectedResponse = await getPreferences(request("/api/account/preferences", undefined, pending.pendingToken, "GET"));
    expect(protectedResponse.status).toBe(401);
    expect((await verifyTwoFactor(request("/api/auth/two-factor/verify", { pendingToken: pending.pendingToken, code: "not-a-code" }))).status).toBe(401);
    const code = totpCode(tokenData.secret, Math.floor(Date.now() / 30_000));
    const completed = await verifyTwoFactor(request("/api/auth/two-factor/verify", { pendingToken: pending.pendingToken, code }));
    expect(completed.status).toBe(200);
    expect(await currentUser()).not.toBeNull();

    const secondLogin = await login(request("/api/auth/login", { email: account.email, password: localPassword }));
    const secondPending = await secondLogin.json();
    expect((await verifyTwoFactor(request("/api/auth/two-factor/verify", { pendingToken: secondPending.pendingToken, code }))).status).toBe(401);
  });

  it("uses recovery codes once and rate limits the second step per account", async () => {
    const account = await createUser("Recovery login");
    await enableTwoFactorDirect(account.id);
    const recoveryCode = "ABCDE-FGHIJ-KLMNO-PQRST";
    await db.twoFactorRecoveryCode.create({ data: { userId: account.id, codeHash: hashOpaqueToken(recoveryCode.replaceAll("-", "").toLowerCase()) } });
    const firstLogin = await login(request("/api/auth/login", { email: account.email, password: localPassword }));
    const firstPending = await firstLogin.json();
    expect((await verifyTwoFactor(request("/api/auth/two-factor/verify", { pendingToken: firstPending.pendingToken, code: recoveryCode }, undefined, "POST"))).status).toBe(200);
    const secondLogin = await login(request("/api/auth/login", { email: account.email, password: localPassword }));
    const secondPending = await secondLogin.json();
    expect((await verifyTwoFactor(request("/api/auth/two-factor/verify", { pendingToken: secondPending.pendingToken, code: recoveryCode }))).status).toBe(401);

    const throttledAccount = await createUser("Rate limited 2FA");
    await enableTwoFactorDirect(throttledAccount.id);
    const pendingResponse = await login(request("/api/auth/login", { email: throttledAccount.email, password: localPassword }));
    const pending = await pendingResponse.json();
    const responses = [];
    for (let attempt = 0; attempt < 6; attempt++) responses.push(await verifyTwoFactor(request("/api/auth/two-factor/verify", { pendingToken: pending.pendingToken, code: "not-a-code" })));
    expect(responses.some(response => response.status === 429)).toBe(true);
  });
});

describe("Phase 2B account privacy", () => {
  it("GET confirmation render and repeated render leave the deletion token unused", async () => {
    const account = await createUser("Deletion confirmation page", email());
    const session = await createSessionToken(account.id);
    await requestDeletion(request("/api/account/delete/request", {}, session));
    const token = outbox.findLast(item => item.kind === "delete")!.token;
    const tokenRowBefore = await db.accountDeletionToken.findUniqueOrThrow({ where: { tokenHash: hashOpaqueToken(token) } });
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const props = { searchParams: Promise.resolve({ token }) };

    const firstRender = renderToStaticMarkup(await ConfirmAccountDeletionPage(props));
    const secondRender = renderToStaticMarkup(await ConfirmAccountDeletionPage(props));

    expect(firstRender).toContain("Confirm account deletion");
    expect(secondRender).toContain("Confirm account deletion");
    expect(firstRender).not.toContain(token);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect((await db.accountDeletionToken.findUniqueOrThrow({ where: { id: tokenRowBefore.id } })).usedAt).toBeNull();
    fetchSpy.mockRestore();
  });

  it("requires deletion confirmation, anonymizes account data, revokes sessions and rejects token reuse", async () => {
    const account = await createUser("Private Name", email());
    await db.user.update({ where: { id: account.id }, data: { platformRole: "ADMIN" } });
    const session = await createSessionToken(account.id);
    const requested = await requestDeletion(request("/api/account/delete/request", {}, session));
    expect(requested.status).toBe(200);
    expect(await db.user.findUniqueOrThrow({ where: { id: account.id } })).toMatchObject({ name: "Private Name", email: account.email });
    const token = outbox.findLast(item => item.kind === "delete")!.token;
    expect((await db.accountDeletionToken.findUniqueOrThrow({ where: { tokenHash: hashOpaqueToken(token) } })).tokenHash).not.toBe(token);

    const deleted = await confirmDeletion(request("/api/account/delete/confirm", { token }));
    expect(deleted.status).toBe(200);
    const anonymized = await db.user.findUniqueOrThrow({ where: { id: account.id } });
    expect(anonymized).toMatchObject({ name: "Deleted user", email: `deleted+${account.id}@redacted.invalid`, passwordHash: null, emailVerifiedAt: null, platformRole: "USER", totpSecretEncrypted: null });
    expect(anonymized.email).not.toBe(account.email);
    expect(await currentUser(request("/api/account/preferences", undefined, session, "GET"))).toBeNull();
    expect((await login(request("/api/auth/login", { email: account.email, password: localPassword }))).status).toBe(401);
    expect((await confirmDeletion(request("/api/account/delete/confirm", { token }))).status).toBe(400);
  });

  it("refuses deletion for the only owner of an active café until another owner is assigned", async () => {
    const owner = await createUser("Only cafe owner");
    const cafe = await db.cafe.create({ data: { slug: randomBytes(8).toString("hex"), name: "Protected Cafe", city: "Test", address: "1 Main", published: true, verified: true } });
    await db.cafeMembership.create({ data: { userId: owner.id, cafeId: cafe.id, role: "OWNER" } });
    const session = await createSessionToken(owner.id);
    await requestDeletion(request("/api/account/delete/request", {}, session));
    const token = outbox.findLast(item => item.kind === "delete")!.token;
    const denied = await confirmDeletion(request("/api/account/delete/confirm", { token }));
    expect(denied.status).toBe(409);
    expect((await denied.json()).error).toContain(cafe.name);
    expect((await db.user.findUniqueOrThrow({ where: { id: owner.id } })).name).toBe("Only cafe owner");

    const newOwner = await createUser("Second cafe owner");
    await db.cafeMembership.create({ data: { userId: newOwner.id, cafeId: cafe.id, role: "OWNER" } });
    expect((await confirmDeletion(request("/api/account/delete/confirm", { token }))).status).toBe(200);
  });

  it("rejects an older deletion link after a newer request and accepts only the newest token", async () => {
    const account = await createUser("Repeated deletion request", email());
    const session = await createSessionToken(account.id);
    await requestDeletion(request("/api/account/delete/request", {}, session));
    const olderToken = outbox.findLast(item => item.kind === "delete")!.token;
    await requestDeletion(request("/api/account/delete/request", {}, session));
    const newestToken = outbox.findLast(item => item.kind === "delete")!.token;

    expect(newestToken).not.toBe(olderToken);
    expect((await confirmDeletion(request("/api/account/delete/confirm", { token: olderToken }))).status).toBe(400);
    expect((await db.accountDeletionToken.findUniqueOrThrow({ where: { tokenHash: hashOpaqueToken(olderToken) } })).usedAt).not.toBeNull();
    expect((await confirmDeletion(request("/api/account/delete/confirm", { token: newestToken }))).status).toBe(200);
    expect(await currentUser(request("/api/account/preferences", undefined, session, "GET"))).toBeNull();
  });

  it("rejects an expired deletion confirmation without changing the account", async () => {
    const account = await createUser("Expired deletion request", email());
    const session = await createSessionToken(account.id);
    await requestDeletion(request("/api/account/delete/request", {}, session));
    const token = outbox.findLast(item => item.kind === "delete")!.token;
    const tokenHash = hashOpaqueToken(token);
    await db.accountDeletionToken.update({ where: { tokenHash }, data: { expiresAt: new Date(Date.now() - 1_000) } });

    expect((await confirmDeletion(request("/api/account/delete/confirm", { token }))).status).toBe(400);
    expect(await db.user.findUniqueOrThrow({ where: { id: account.id } })).toMatchObject({ name: account.name, email: account.email });
    expect((await db.accountDeletionToken.findUniqueOrThrow({ where: { tokenHash } })).usedAt).toBeNull();
  });

  it("exports only the requesting user's data, omits secrets, and limits exports to one per day", async () => {
    const account = await createUser("Export owner");
    const other = await createUser("Other account");
    const cafe = await db.cafe.create({ data: { slug: randomBytes(8).toString("hex"), name: "Export Cafe", city: "Test", address: "2 Main" } });
    const ownOrder = await db.order.create({ data: { cafeId: cafe.id, customerId: account.id, idempotencyKey: randomBytes(8).toString("hex"), subtotalMinor: 100, totalMinor: 100 } });
    await db.order.create({ data: { cafeId: cafe.id, customerId: other.id, idempotencyKey: randomBytes(8).toString("hex"), subtotalMinor: 200, totalMinor: 200 } });
    await db.user.update({ where: { id: account.id }, data: { totpSecretEncrypted: "never-export-this-secret" } });
    const token = await createSessionToken(account.id);
    const first = await getExport(request("/api/account/export", undefined, token, "GET"));
    expect(first.status).toBe(200);
    expect(first.headers.get("Content-Disposition")).toContain("attachment");
    const body = await first.json();
    expect(body.account.orders.map((order: { id: string }) => order.id)).toEqual([ownOrder.id]);
    expect(JSON.stringify(body)).not.toContain("never-export-this-secret");
    for (const field of ["passwordHash", "totpSecretEncrypted", "recoveryCodes", "tokenHash", "sessionToken"]) expect(JSON.stringify(body)).not.toContain(field);
    expect((await getExport(request("/api/account/export", undefined, token, "GET"))).status).toBe(429);
  });

  it("validates preferences and rejects unknown fields", async () => {
    const account = await createUser("Preference owner");
    const token = await createSessionToken(account.id);
    expect((await getPreferences(request("/api/account/preferences", undefined, token, "GET"))).status).toBe(200);
    const saved = await patchPreferences(request("/api/account/preferences", { emailNotificationsEnabled: false, marketingEnabled: true }, token, "PATCH"));
    expect(await saved.json()).toEqual({ emailNotificationsEnabled: false, marketingEnabled: true });
    expect((await patchPreferences(request("/api/account/preferences", { isAdmin: true }, token, "PATCH"))).status).toBe(400);
    expect((await patchPreferences(request("/api/account/preferences", { marketingEnabled: "yes" }, token, "PATCH"))).status).toBe(400);
  });
});
