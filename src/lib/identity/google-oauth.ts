import { createHash, createPublicKey, randomBytes, timingSafeEqual, verify } from "node:crypto";
import { identityExtrasRepository } from "./extras-repository";
import { decryptIdentitySecret, encryptIdentitySecret, hashOpaqueToken, newOpaqueToken } from "./crypto";
import { googleIdTokenVerifyMode, type GoogleIdTokenVerifyMode } from "../environment";

const DEV_REDIRECT = "http://localhost:3000/api/auth/google/callback";
const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const GOOGLE_TOKENINFO_ENDPOINT = "https://oauth2.googleapis.com/tokeninfo";
const GOOGLE_JWKS_ENDPOINT = "https://www.googleapis.com/oauth2/v3/certs";

type OAuthOptions = { fetcher?: typeof fetch; tokenEndpoint?: string; jwksEndpoint?: string; now?: () => number; verifyMode?: GoogleIdTokenVerifyMode };
type GoogleClaims = { iss?: string; aud?: string | string[]; azp?: string; exp?: number; iat?: number; nonce?: string; sub?: string; email?: string; email_verified?: boolean; name?: string };
type VerifyContext = { clientId: string; nonceHash: string; nowMs: number };

interface GoogleIdTokenVerifier {
  verify(idToken: unknown, context: VerifyContext): Promise<GoogleClaims>;
}

export class GoogleOAuthError extends Error {
  constructor(public readonly code: "NOT_CONFIGURED" | "INVALID_STATE" | "TOKEN_EXCHANGE" | "INVALID_ID_TOKEN" | "ACCOUNT_LINK_REQUIRED" | "EMAIL_UNVERIFIED" | "IDENTITY_ALREADY_LINKED" | "PENDING_SIGNUP_INVALID" | "INVALID_REQUESTED_ROLE") { super(code); }
}

export function googleOAuthConfig(env: NodeJS.ProcessEnv = process.env) {
  const clientId = env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = env.GOOGLE_CLIENT_SECRET?.trim();
  const redirectUri = env.GOOGLE_REDIRECT_URI?.trim() || (env.NODE_ENV === "production" ? "" : DEV_REDIRECT);
  const encryptionKey = Buffer.from(env.CAFEHUB_IDENTITY_ENCRYPTION_KEY || "", "base64");
  if (!clientId || !clientSecret || !redirectUri || clientId.startsWith("replace-") || clientSecret.startsWith("replace-") || encryptionKey.length !== 32) return null;
  if (env.NODE_ENV !== "production" && redirectUri !== DEV_REDIRECT) return null;
  try { const uri = new URL(redirectUri); if (uri.protocol !== "https:" && env.NODE_ENV === "production") return null; } catch { return null; }
  return { clientId, clientSecret, redirectUri };
}

function safeEqualHex(left: string, right: string) {
  const a = Buffer.from(left, "hex"), b = Buffer.from(right, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

// TEMP_GOOGLE_DIAGNOSTICS_BEGIN: retained only for the explicit JWKS fallback.
function googleIdDiagnostic(step: string, details: Record<string, unknown> = {}) {
  if (process.env.NODE_ENV !== "production") console.info("[google-id-token]", step, JSON.stringify(details));
}
function invalidIdToken(step: string): never {
  googleIdDiagnostic(step, { errorClass: "GoogleOAuthError", message: "INVALID_ID_TOKEN" });
  throw new GoogleOAuthError("INVALID_ID_TOKEN");
}
// TEMP_GOOGLE_DIAGNOSTICS_END

function tokenInfoDiagnostic(details: { status?: number; errorClass?: string }) {
  if (process.env.NODE_ENV !== "production") console.info("[google-id-token] tokeninfo", JSON.stringify(details));
}

function errorClass(error: unknown) {
  return error instanceof Error ? error.constructor.name : "Unknown";
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function numericClaim(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value)) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

class TokenInfoVerifier implements GoogleIdTokenVerifier {
  constructor(private readonly fetcher: typeof fetch) {}

  async verify(idToken: unknown, context: VerifyContext): Promise<GoogleClaims> {
    if (typeof idToken !== "string" || idToken.length === 0) throw new GoogleOAuthError("INVALID_ID_TOKEN");
    const url = new URL(GOOGLE_TOKENINFO_ENDPOINT);
    url.search = new URLSearchParams({ id_token: idToken }).toString();

    let response: Response;
    try {
      response = await this.fetcher(url, { method: "GET", cache: "no-store", signal: AbortSignal.timeout(5_000) });
    } catch (error) {
      tokenInfoDiagnostic({ errorClass: errorClass(error) });
      throw new GoogleOAuthError("INVALID_ID_TOKEN");
    }
    tokenInfoDiagnostic({ status: response.status });
    if (response.status !== 200) throw new GoogleOAuthError("INVALID_ID_TOKEN");

    let payload: unknown;
    try {
      payload = await response.json();
    } catch (error) {
      tokenInfoDiagnostic({ errorClass: errorClass(error) });
      throw new GoogleOAuthError("INVALID_ID_TOKEN");
    }
    const raw = record(payload);
    if (!raw || Object.hasOwn(raw, "error") || Object.hasOwn(raw, "error_description")) throw new GoogleOAuthError("INVALID_ID_TOKEN");

    const claims: GoogleClaims = {
      iss: typeof raw.iss === "string" ? raw.iss : undefined,
      aud: typeof raw.aud === "string" ? raw.aud : undefined,
      azp: typeof raw.azp === "string" ? raw.azp : undefined,
      exp: numericClaim(raw.exp),
      iat: numericClaim(raw.iat),
      nonce: typeof raw.nonce === "string" ? raw.nonce : undefined,
      sub: typeof raw.sub === "string" ? raw.sub : undefined,
      email: typeof raw.email === "string" ? raw.email : undefined,
      email_verified: raw.email_verified === true || raw.email_verified === "true",
      name: typeof raw.name === "string" ? raw.name : undefined,
    };
    const currentSeconds = Math.floor(context.nowMs / 1000);
    if (
      (claims.iss !== "https://accounts.google.com" && claims.iss !== "accounts.google.com") ||
      claims.aud !== context.clientId ||
      (Object.hasOwn(raw, "azp") && raw.azp !== context.clientId) ||
      claims.exp === undefined || claims.exp <= currentSeconds ||
      claims.iat === undefined || claims.iat > currentSeconds + 60 ||
      !claims.sub || !claims.email?.trim() || !claims.nonce ||
      !safeEqualHex(hashOpaqueToken(claims.nonce), context.nonceHash)
    ) {
      throw new GoogleOAuthError("INVALID_ID_TOKEN");
    }
    return claims;
  }
}

class JwksVerifier implements GoogleIdTokenVerifier {
  constructor(private readonly fetcher: typeof fetch, private readonly jwksEndpoint: string) {}

  async verify(idToken: unknown, context: VerifyContext): Promise<GoogleClaims> {
    googleIdDiagnostic("configuration", { clientIdSet: Boolean(process.env.GOOGLE_CLIENT_ID?.trim()), clientIdLength: process.env.GOOGLE_CLIENT_ID?.trim().length ?? 0 });
    if (typeof idToken !== "string") invalidIdToken("id-token-presence");
    const parts = idToken.split(".");
    if (parts.length !== 3) invalidIdToken("jwt-segments");
    let header: { alg?: string; kid?: string }, claims: GoogleClaims, signature: Buffer;
    try {
      header = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
      claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
      signature = Buffer.from(parts[2], "base64url");
    } catch { invalidIdToken("jwt-decode"); }
    if (header.alg !== "RS256" || !header.kid || !claims.sub || !claims.email || !claims.exp || !claims.iat || !claims.nonce) invalidIdToken("algorithm-required-claims");
    const currentSeconds = Math.floor(context.nowMs / 1000);
    googleIdDiagnostic("clock", { localMinusIatSeconds: typeof claims.iat === "number" ? Math.floor(Date.now() / 1000) - claims.iat : null });
    googleIdDiagnostic("issuer", { expected: ["https://accounts.google.com", "accounts.google.com"], received: ["https://accounts.google.com", "accounts.google.com"].includes(claims.iss ?? "") ? claims.iss : "[unexpected issuer redacted]" });
    if (claims.exp <= currentSeconds || claims.iat > currentSeconds + 60 || claims.iss !== "https://accounts.google.com" && claims.iss !== "accounts.google.com") invalidIdToken(claims.exp <= currentSeconds ? "expiry-exp" : claims.iat > currentSeconds + 60 ? "issued-at-iat" : "issuer");
    const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    googleIdDiagnostic("audience", { expected: "[configured client ID redacted]", received: "[audience values redacted]", expectedLength: context.clientId.length, receivedLengths: audiences.map(value => typeof value === "string" ? value.length : null), matches: audiences.includes(context.clientId) });
    if (!audiences.includes(context.clientId) || (audiences.length > 1 && claims.azp !== context.clientId)) invalidIdToken("audience-or-authorized-party");
    if (!safeEqualHex(hashOpaqueToken(claims.nonce), context.nonceHash)) invalidIdToken("nonce");
    let jwks: { keys?: JsonWebKey[] };
    try {
      const jwksResponse = await this.fetcher(this.jwksEndpoint, { cache: "no-store" });
      googleIdDiagnostic("jwks-http", { http200: jwksResponse.status === 200 });
      if (!jwksResponse.ok) throw new Error("JWKS fetch failed");
      jwks = await jwksResponse.json() as { keys?: JsonWebKey[] };
      googleIdDiagnostic("jwks-keys", { keyCount: Array.isArray(jwks.keys) ? jwks.keys.length : 0 });
    } catch { invalidIdToken("jwks-fetch-or-decode"); }
    const jwk = jwks.keys?.find(key => {
      const candidate = key as JsonWebKey & { kid?: string; alg?: string; kty?: string; use?: string };
      return candidate.kid === header.kid && candidate.alg === "RS256" && candidate.kty === "RSA" && candidate.use === "sig";
    });
    if (!jwk) invalidIdToken("jwks-key-selection");
    let validSignature = false;
    try { validSignature = verify("RSA-SHA256", Buffer.from(`${parts[0]}.${parts[1]}`), createPublicKey({ key: jwk as unknown as import("node:crypto").JsonWebKey, format: "jwk" }), signature); } catch { validSignature = false; }
    if (!validSignature) invalidIdToken("signature");
    googleIdDiagnostic("verification-complete");
    return claims;
  }
}

export function createGoogleOAuthService(options: OAuthOptions = {}) {
  const fetcher = options.fetcher ?? fetch;
  const now = options.now ?? Date.now;
  const tokenEndpoint = options.tokenEndpoint ?? GOOGLE_TOKEN_ENDPOINT;
  const jwksEndpoint = options.jwksEndpoint ?? GOOGLE_JWKS_ENDPOINT;
  const verifyMode = options.verifyMode ?? googleIdTokenVerifyMode();
  const verifier: GoogleIdTokenVerifier = verifyMode === "jwks"
    ? new JwksVerifier(fetcher, jwksEndpoint)
    : new TokenInfoVerifier(fetcher);

  async function start(purpose: "SIGN_IN" | "LINK", userId: string | null) {
    const config = googleOAuthConfig();
    if (!config) throw new GoogleOAuthError("NOT_CONFIGURED");
    const state = newOpaqueToken(), verifier = newOpaqueToken(), nonce = newOpaqueToken();
    await identityExtrasRepository.createOAuthTransaction({
      stateHash: hashOpaqueToken(state), nonceHash: hashOpaqueToken(nonce), codeVerifierEncrypted: encryptIdentitySecret(verifier),
      purpose, userId, expiresAt: new Date(now() + 5 * 60_000),
    });
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.search = new URLSearchParams({ client_id: config.clientId, redirect_uri: config.redirectUri, response_type: "code", scope: "openid email profile", state, nonce, code_challenge: challenge, code_challenge_method: "S256", access_type: "online" }).toString();
    return url.toString();
  }

  async function exchangeAndVerify(code: string, stateValue: string) {
    const config = googleOAuthConfig();
    if (!config || code.length < 10 || code.length > 2048 || /[\u0000-\u001f\u007f]/.test(code) || !/^[A-Za-z0-9_-]{32,64}$/.test(stateValue)) throw new GoogleOAuthError("INVALID_STATE");
    const transaction = await identityExtrasRepository.consumeOAuthTransaction(hashOpaqueToken(stateValue), new Date(now()));
    if (!transaction) throw new GoogleOAuthError("INVALID_STATE");
    let response: Response;
    try {
      response = await fetcher(tokenEndpoint, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ code, client_id: config.clientId, client_secret: config.clientSecret, redirect_uri: config.redirectUri, grant_type: "authorization_code", code_verifier: decryptIdentitySecret(transaction.codeVerifierEncrypted) }), cache: "no-store" });
    } catch { throw new GoogleOAuthError("TOKEN_EXCHANGE"); }
    if (!response.ok) throw new GoogleOAuthError("TOKEN_EXCHANGE");
    const tokens = await response.json() as { id_token?: unknown };
    const claims = await verifier.verify(tokens.id_token, { clientId: config.clientId, nonceHash: transaction.nonceHash, nowMs: now() });
    return { transaction, claims };
  }

  async function signIn(code: string, state: string) {
    const { transaction, claims } = await exchangeAndVerify(code, state);
    if (transaction.purpose !== "SIGN_IN" || transaction.userId) throw new GoogleOAuthError("INVALID_STATE");
    const email = claims.email!.trim().toLowerCase();
    const linked = await identityExtrasRepository.findGoogleIdentity(claims.sub!);
    if (linked) return { user: linked.user, linked: true };
    if (await identityExtrasRepository.findUserByEmail(email)) throw new GoogleOAuthError(claims.email_verified === true ? "ACCOUNT_LINK_REQUIRED" : "EMAIL_UNVERIFIED");
    const pendingToken = newOpaqueToken();
    await identityExtrasRepository.createPendingGoogleSignup({ tokenHash: hashOpaqueToken(pendingToken), name: claims.name?.trim() || email, email, emailVerifiedAt: claims.email_verified === true ? new Date(now()) : null, googleSubject: claims.sub!, expiresAt: new Date(now() + 10 * 60_000) });
    return { pendingToken, linked: false };
  }

  async function link(code: string, state: string, sessionUserId: string) {
    const { transaction, claims } = await exchangeAndVerify(code, state);
    if (transaction.purpose !== "LINK" || transaction.userId !== sessionUserId) throw new GoogleOAuthError("INVALID_STATE");
    if (claims.email_verified !== true) throw new GoogleOAuthError("EMAIL_UNVERIFIED");
    const existing = await identityExtrasRepository.findGoogleIdentity(claims.sub!);
    if (existing && existing.user.id !== sessionUserId) throw new GoogleOAuthError("IDENTITY_ALREADY_LINKED");
    if (existing) return existing.user;
    try {
      await identityExtrasRepository.linkGoogleIdentity(sessionUserId, claims.sub!, claims.email!.trim().toLowerCase());
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") throw new GoogleOAuthError("IDENTITY_ALREADY_LINKED");
      throw error;
    }
    const linked = await identityExtrasRepository.findGoogleIdentity(claims.sub!);
    if (!linked) throw new GoogleOAuthError("IDENTITY_ALREADY_LINKED");
    return linked.user;
  }

  async function complete(code: string, state: string, sessionUserId?: string) {
    const { transaction, claims } = await exchangeAndVerify(code, state);
    if (transaction.purpose === "LINK") {
      if (!sessionUserId || transaction.userId !== sessionUserId) throw new GoogleOAuthError("INVALID_STATE");
      if (claims.email_verified !== true) throw new GoogleOAuthError("EMAIL_UNVERIFIED");
      const existing = await identityExtrasRepository.findGoogleIdentity(claims.sub!);
      if (existing && existing.user.id !== sessionUserId) throw new GoogleOAuthError("IDENTITY_ALREADY_LINKED");
      if (!existing) {
        try { await identityExtrasRepository.linkGoogleIdentity(sessionUserId, claims.sub!, claims.email!.trim().toLowerCase()); }
        catch (error) {
          if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") throw new GoogleOAuthError("IDENTITY_ALREADY_LINKED");
          throw error;
        }
      }
      const linked = await identityExtrasRepository.findGoogleIdentity(claims.sub!);
      if (!linked || linked.user.id !== sessionUserId) throw new GoogleOAuthError("IDENTITY_ALREADY_LINKED");
      return { user: linked.user, purpose: "LINK" as const };
    }
    if (transaction.userId) throw new GoogleOAuthError("INVALID_STATE");
    const email = claims.email!.trim().toLowerCase();
    const linked = await identityExtrasRepository.findGoogleIdentity(claims.sub!);
    if (linked) return { user: linked.user, purpose: "SIGN_IN" as const };
    if (await identityExtrasRepository.findUserByEmail(email)) throw new GoogleOAuthError(claims.email_verified === true ? "ACCOUNT_LINK_REQUIRED" : "EMAIL_UNVERIFIED");
    const pendingToken = newOpaqueToken();
    await identityExtrasRepository.createPendingGoogleSignup({ tokenHash: hashOpaqueToken(pendingToken), name: claims.name?.trim() || email, email, emailVerifiedAt: claims.email_verified === true ? new Date(now()) : null, googleSubject: claims.sub!, expiresAt: new Date(now() + 10 * 60_000) });
    return { user: { id: "pending-google-signup", name: claims.name?.trim() || email, email, emailVerifiedAt: claims.email_verified === true ? new Date(now()) : null, platformRole: "USER" as const, approvalStatus: "PENDING" as const }, pendingToken, purpose: "SIGN_UP" as const };
  }

  async function completeSignup(pendingToken: string, requestedRole: "CUSTOMER" | "CAFE_OWNER") {
    if (requestedRole !== "CUSTOMER" && requestedRole !== "CAFE_OWNER") throw new GoogleOAuthError("INVALID_REQUESTED_ROLE");
    if (!/^[A-Za-z0-9_-]{43}$/.test(pendingToken)) throw new GoogleOAuthError("PENDING_SIGNUP_INVALID");
    try {
      const user = await identityExtrasRepository.completePendingGoogleSignup(hashOpaqueToken(pendingToken), requestedRole, `!google$${hashOpaqueToken(newOpaqueToken())}`, new Date(now()));
      if (!user) throw new GoogleOAuthError("PENDING_SIGNUP_INVALID");
      return user;
    } catch (error) {
      if (error instanceof GoogleOAuthError) throw error;
      if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") throw new GoogleOAuthError("ACCOUNT_LINK_REQUIRED");
      throw error;
    }
  }

  return { start, signIn, link, complete, completeSignup };
}

export const googleOAuthService = createGoogleOAuthService();
