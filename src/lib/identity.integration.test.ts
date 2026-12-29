import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { identityRepository } from "./identity/repository";
import { performance } from "node:perf_hooks";
import bcrypt from "bcryptjs";
import { PrismaClient, Role } from "@prisma/client";
import { requireTestDatabase } from "./environment";

const outbox = vi.hoisted(() => [] as { kind: "verify" | "reset"; email: string; token: string }[]);
vi.mock("./identity/email-sender", () => ({
  createEmailSender: () => ({
    sendVerification: async (message: { email: string; token: string }) => { outbox.push({ kind: "verify", email: message.email, token: message.token }); },
    sendPasswordReset: async (message: { email: string; token: string }) => { outbox.push({ kind: "reset", email: message.email, token: message.token }); },
  }),
}));

requireTestDatabase();
const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (name: string) => jar.has(name) ? { value: jar.get(name) } : undefined, set: (name: string, value: string) => jar.set(name, value), delete: (name: string) => jar.delete(name) }) }));

import { POST as register } from "../app/api/auth/register/route";
import { POST as login } from "../app/api/auth/login/route";
import { POST as logout } from "../app/api/auth/logout/route";
import { POST as resetRequest } from "../app/api/auth/password-reset/request/route";
import { POST as resetConfirm } from "../app/api/auth/password-reset/confirm/route";
import { POST as verifyEmail } from "../app/api/auth/verify-email/route";
import { POST as resendVerification } from "../app/api/auth/verify-email/request/route";
import { POST as changePassword } from "../app/api/auth/password/change/route";
import { POST as adminVerify } from "../app/api/admin/cafes/[id]/verify/route";
import { POST as manageCafe } from "../app/api/cafes/[id]/manage/route";
import { GET as staffOrders } from "../app/api/staff/orders/route";
import { GET as getOrder, PATCH as patchOrder } from "../app/api/orders/[id]/route";
import { createSessionToken, currentUser } from "./auth";
import { hashOpaqueToken } from "./identity/crypto";
import { POST as createOwnerCafe } from "../app/api/owner/cafes/route";
import { GET as getCart, POST as postOrders } from "../app/api/orders/route";

const db = new PrismaClient();
const request = (path: string, body?: unknown, headers: Record<string, string> = {}, method?: string) => new Request("http://localhost" + path, {
  method: method ?? (body === undefined ? "GET" : "POST"),
  headers: { "content-type": "application/json", ...headers },
  body: body === undefined ? undefined : JSON.stringify(body),
});
const email = () => randomUUID() + "@identity.test";
const strongPassword = "CafeHub-safe-password-2030";
const auth = (token: string) => ({ authorization: `Bearer ${token}` });
const routeParams = (id: string) => ({ params: Promise.resolve({ id }) });

async function createFixtureUser(name: string, platformRole: "USER" | "ADMIN" = "USER") {
  return db.user.create({ data: { name, email: email(), passwordHash: "fixture-only", platformRole } });
}

async function primeAccountLimit(account: string) {
  const key = createHash("sha256").update(`account:${account.trim().toLowerCase()}`).digest("hex");
  const windowStart = new Date(Math.floor(Date.now() / 900000) * 900000);
  await db.authRateLimit.create({ data: { key, windowStart, count: 5 } });
}

beforeEach(async () => {
  outbox.length = 0;
  jar.clear();
  await db.authRateLimit.deleteMany();
});
afterAll(() => db.$disconnect());

describe("Phase 2A identity", () => {
  it("requires a requested role and keeps new accounts pending until approval", async () => {
    const account = email();
    for (const requestedRole of [undefined, "ADMIN", "WAITER", "KITCHEN"]) {
      const body = { name: "Role Choice", email: account, password: strongPassword, ...(requestedRole ? { requestedRole } : {}) };
      expect((await register(request("/api/auth/register", body))).status).toBe(400);
    }
    expect(await db.user.findUnique({ where: { email: account } })).toBeNull();
    const response = await register(request("/api/auth/register", { name: "Role Choice", email: account, password: strongPassword, requestedRole: "CAFE_OWNER" }));
    expect(response.status).toBe(202);
    const user = await db.user.findUniqueOrThrow({ where: { email: account }, include: { accountApplication: true } });
    expect(user).toMatchObject({ approvalStatus: "PENDING", accountApplication: { status: "PENDING", requestedRole: "CAFE_OWNER" } });
    const token = await createSessionToken(user.id);
    const cartResponse = await getCart(request("/api/orders", undefined, auth(token), "GET"));
    expect(cartResponse.status).toBe(403);
    expect(await cartResponse.json()).toMatchObject({ code: "APPROVAL_PENDING" });
    const ownerResponse = await createOwnerCafe(request("/api/owner/cafes", { slug: "pending-cafe", name: "Pending Café", address: "Test address", city: "Test" }, auth(token)));
    expect(ownerResponse.status).toBe(403);
    expect(await ownerResponse.json()).toMatchObject({ code: "APPROVAL_PENDING" });
  });

  it("allows a pending user to change password without enabling customer routes", async () => {
    const account = email();
    await register(request("/api/auth/register", { name: "Pending password change", email: account, password: strongPassword, requestedRole: "CUSTOMER" }));
    const user = await db.user.findUniqueOrThrow({ where: { email: account } });
    const token = await createSessionToken(user.id);
    const changedPassword = await changePassword(request("/api/auth/password/change", { currentPassword: strongPassword, newPassword: "CafeHub-updated-password-2031", client: "mobile" }, auth(token)));
    expect(changedPassword.status).toBe(200);
    expect(await db.user.findUniqueOrThrow({ where: { id: user.id } })).toMatchObject({ approvalStatus: "PENDING" });
    const rotatedToken = (await changedPassword.json()).token as string;
    const blocked = await getCart(request("/api/orders", undefined, auth(rotatedToken), "GET"));
    expect(blocked.status).toBe(403);
    expect(await blocked.json()).toMatchObject({ code: "APPROVAL_PENDING" });
  });

  it("requires an approved CUSTOMER application for cart and checkout", async () => {
    const user = await createFixtureUser("Approved account without application");
    const token = await createSessionToken(user.id);
    const cart = await getCart(request("/api/orders", undefined, auth(token), "GET"));
    expect(cart.status).toBe(403);
    expect(await cart.json()).toMatchObject({ code: "REQUESTED_ROLE_REQUIRED" });

    const checkout = await postOrders(request("/api/orders", { action: "create", cartRevision: 1, quoteHash: "0".repeat(64) }, auth(token), "POST"));
    expect(checkout.status).toBe(403);
    expect(await checkout.json()).toMatchObject({ code: "REQUESTED_ROLE_REQUIRED" });
  });

  it("registers with Argon2id, returns no credentials, and reports a generic duplicate error", async () => {
    const account = email();
    const body = { name: "CafeHub User", email: account, password: strongPassword, requestedRole: "CUSTOMER" };
    const first = await register(request("/api/auth/register", body));
    const duplicate = await register(request("/api/auth/register", body));
    expect(first.status).toBe(202);
    expect(duplicate.status).toBe(409);
    const firstBody = await first.json();
    expect(await duplicate.json()).toEqual({ error: "Unable to create an account with those details. Try signing in or resetting your password." });
    const stored = await db.user.findUniqueOrThrow({ where: { email: account } });
    expect(stored.passwordHash?.startsWith("$argon2id$")).toBe(true);
    expect(stored.passwordHash).not.toContain(strongPassword);
    expect(stored.emailVerifiedAt).toBeNull();
    expect(outbox.filter(item => item.kind === "verify")).toHaveLength(1);
    expect(JSON.stringify(firstBody)).not.toContain(stored.passwordHash);
    expect(JSON.stringify(firstBody)).not.toContain(outbox[0].token);
    const bodyText = JSON.stringify(await (await register(request("/api/auth/register", { ...body, email: email(), password: "weak" }))).json());
    expect(bodyText).not.toContain(stored.passwordHash);
    expect(bodyText).not.toContain(strongPassword);
  });

  it("treats email addresses that differ only by case as the same account", async () => {
    const account = email();
    const first = await register(request("/register", { name: "Case User", email: account, password: strongPassword, requestedRole: "CUSTOMER" }));
    const duplicate = await register(request("/register", { name: "Case User", email: account.toUpperCase(), password: strongPassword, requestedRole: "CUSTOMER" }));
    expect(first.status).toBe(202);
    expect(duplicate.status).toBe(409);
    expect(await duplicate.json()).toEqual({ error: "Unable to create an account with those details. Try signing in or resetting your password." });
    expect(await db.user.count({ where: { email: account.toLowerCase() } })).toBe(1);
  });

  it("rejects weak passwords", async () => {
    const response = await register(request("/api/auth/register", { name: "Weak", email: email(), password: "too-short", requestedRole: "CUSTOMER" }));
    expect(response.status).toBe(400);
    expect(JSON.stringify(await response.json())).not.toContain("too-short");
  });

  it("uses generic login errors and comparable Argon2id work for wrong and unknown accounts", async () => {
    const account = email();
    await register(request("/register", { name: "Login User", email: account, password: strongPassword, requestedRole: "CUSTOMER" }));
    const knownStart = performance.now();
    const known = await login(request("/login", { email: account, password: "wrong-password-2030" }));
    const knownMs = performance.now() - knownStart;
    const missingStart = performance.now();
    const missing = await login(request("/login", { email: email(), password: "wrong-password-2030" }));
    const missingMs = performance.now() - missingStart;
    expect(known.status).toBe(401);
    expect(missing.status).toBe(known.status);
    expect(await missing.json()).toEqual(await known.json());
    expect(knownMs).toBeGreaterThan(20);
    expect(missingMs).toBeGreaterThan(20);
    expect(Math.max(knownMs, missingMs) / Math.max(1, Math.min(knownMs, missingMs))).toBeLessThan(8);
  });

  it("creates a mobile session whose database value is only its SHA-256 hash", async () => {
    const account = email();
    await register(request("/register", { name: "Session User", email: account, password: strongPassword, requestedRole: "CUSTOMER" }));
    const response = await login(request("/login", { email: account, password: strongPassword, client: "mobile" }));
    const result = await response.json();
    expect(response.status).toBe(200);
    expect(result.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(JSON.stringify(result)).not.toContain(strongPassword);
    expect(JSON.stringify(result)).not.toContain("$argon2id$");
    const session = await db.authSession.findUniqueOrThrow({ where: { tokenHash: hashOpaqueToken(result.token) } });
    expect(session.tokenHash).not.toBe(result.token);
    expect(session.tokenHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it("revokes every device session when logout uses a mobile bearer token", async () => {
    const account = email();
    await register(request("/register", { name: "Mobile Logout User", email: account, password: strongPassword, requestedRole: "CUSTOMER" }));
    const user = await db.user.findUniqueOrThrow({ where: { email: account } });
    const mobileResponse = await login(request("/login", { email: account, password: strongPassword, client: "mobile" }));
    const mobileToken = (await mobileResponse.json()).token as string;
    const otherDeviceToken = await createSessionToken(user.id);
    expect(await currentUser(request("/private", undefined, auth(mobileToken)))).not.toBeNull();
    expect(await currentUser(request("/private", undefined, auth(otherDeviceToken)))).not.toBeNull();

    expect((await logout(request("/logout", {}, auth(mobileToken)))).status).toBe(200);
    expect(await currentUser(request("/private", undefined, auth(mobileToken)))).toBeNull();
    expect(await currentUser(request("/private", undefined, auth(otherDeviceToken)))).toBeNull();
  });

  it("upgrades an existing bcrypt password hash after a successful login", async () => {
    const account = email();
    const passwordHash = await bcrypt.hash(strongPassword, 10);
    await db.user.create({ data: { name: "Legacy User", email: account, passwordHash } });
    const response = await login(request("/login", { email: account, password: strongPassword }));
    expect(response.status).toBe(200);
    expect((await db.user.findUniqueOrThrow({ where: { email: account } })).passwordHash?.startsWith("$argon2id$")).toBe(true);
  });

  it("returns generic reset request responses and resets with a single-use token", async () => {
    const account = email();
    await register(request("/register", { name: "Reset User", email: account, password: strongPassword, requestedRole: "CUSTOMER" }));
    const oldSession = await createSessionToken((await db.user.findUniqueOrThrow({ where: { email: account } })).id);
    const knownStart = performance.now();
    const known = await resetRequest(request("/reset-request", { email: account }));
    const knownMs = performance.now() - knownStart;
    const missingStart = performance.now();
    const missing = await resetRequest(request("/reset-request", { email: email() }));
    const missingMs = performance.now() - missingStart;
    expect(known.status).toBe(200);
    const knownBody = await known.json();
    expect(knownBody).toEqual(await missing.json());
    expect(knownMs).toBeGreaterThan(20);
    expect(missingMs).toBeGreaterThan(20);
    expect(Math.max(knownMs, missingMs) / Math.max(1, Math.min(knownMs, missingMs))).toBeLessThan(8);
    const token = outbox.findLast(item => item.kind === "reset")!.token;
    expect(JSON.stringify(knownBody)).not.toContain(token);
    const row = await db.passwordResetToken.findUniqueOrThrow({ where: { tokenHash: hashOpaqueToken(token) } });
    expect(row.tokenHash).not.toBe(token);
    const updated = await resetConfirm(request("/reset-confirm", { token, password: "CafeHub-new-password-2031" }));
    expect(updated.status).toBe(200);
    expect(JSON.stringify(await updated.clone().json())).not.toContain(token);
    expect(await currentUser(request("/orders", undefined, auth(oldSession)))).toBeNull();
    expect((await resetConfirm(request("/reset-confirm", { token, password: "CafeHub-new-password-2031" }))).status).toBe(400);
    expect((await login(request("/login", { email: account, password: "CafeHub-new-password-2031", client: "mobile" }))).status).toBe(200);
    expect((await login(request("/login", { email: account, password: strongPassword }))).status).toBe(401);
  });

  it("password reset revokes sessions on every device", async () => {
    const account = email();
    await register(request("/register", { name: "Reset All Sessions User", email: account, password: strongPassword, requestedRole: "CUSTOMER" }));
    const user = await db.user.findUniqueOrThrow({ where: { email: account } });
    const firstSession = await createSessionToken(user.id);
    const secondSession = await createSessionToken(user.id);
    await resetRequest(request("/reset-request", { email: account }));
    const token = outbox.findLast(item => item.kind === "reset")!.token;

    expect((await resetConfirm(request("/reset-confirm", { token, password: "CafeHub-reset-password-2034" }))).status).toBe(200);
    expect(await currentUser(request("/private", undefined, auth(firstSession)))).toBeNull();
    expect(await currentUser(request("/private", undefined, auth(secondSession)))).toBeNull();
  });

  it("invalidates previous reset tokens and rejects expired reset tokens", async () => {
    const account = email();
    await register(request("/register", { name: "Reset Token User", email: account, password: strongPassword, requestedRole: "CUSTOMER" }));
    await resetRequest(request("/reset-request", { email: account }));
    const firstToken = outbox.findLast(item => item.kind === "reset")!.token;
    await resetRequest(request("/reset-request", { email: account }));
    const secondToken = outbox.findLast(item => item.kind === "reset")!.token;
    expect((await db.passwordResetToken.findUniqueOrThrow({ where: { tokenHash: hashOpaqueToken(firstToken) } })).usedAt).not.toBeNull();
    expect((await resetConfirm(request("/reset-confirm", { token: firstToken, password: "CafeHub-new-password-2032" }))).status).toBe(400);
    await db.passwordResetToken.update({ where: { tokenHash: hashOpaqueToken(secondToken) }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await resetConfirm(request("/reset-confirm", { token: secondToken, password: "CafeHub-new-password-2032" }))).status).toBe(400);
  });

  it("changes the password, revokes prior sessions, and returns only the rotated mobile token", async () => {
    const account = email();
    await register(request("/register", { name: "Change User", email: account, password: strongPassword, requestedRole: "CUSTOMER" }));
    const firstToken = await createSessionToken((await db.user.findUniqueOrThrow({ where: { email: account } })).id);
    const secondToken = await createSessionToken((await db.user.findUniqueOrThrow({ where: { email: account } })).id);
    const response = await changePassword(request("/password-change", { currentPassword: strongPassword, newPassword: "CafeHub-changed-password-2033", client: "mobile" }, auth(firstToken)));
    const result = await response.json();
    expect(response.status).toBe(200);
    expect(result.token).toBeTruthy();
    expect(await currentUser(request("/private", undefined, auth(firstToken)))).toBeNull();
    expect(await currentUser(request("/private", undefined, auth(secondToken)))).toBeNull();
    expect(await currentUser(request("/private", undefined, auth(result.token)))).not.toBeNull();
    expect(JSON.stringify(result)).not.toContain("$argon2id$");
    expect(JSON.stringify(result)).not.toContain("CafeHub-changed-password-2033");
    expect((await login(request("/login", { email: account, password: "CafeHub-changed-password-2033" }))).status).toBe(200);
  });

  it("keeps one unused token per purpose when requests overlap", async () => {
    const user = await createFixtureUser("Concurrent tokens");
    const now = new Date();
    const expires = new Date(now.getTime() + 60_000);
    const hash = () => createHash("sha256").update(randomUUID()).digest("hex");
    await Promise.all([
      identityRepository.issuePasswordReset(user.id, hash(), expires, now),
      identityRepository.issuePasswordReset(user.id, hash(), expires, now),
      identityRepository.issueEmailVerification(user.id, hash(), expires, now),
      identityRepository.issueEmailVerification(user.id, hash(), expires, now),
    ]);
    const active = { userId: user.id, usedAt: null };
    expect(await db.passwordResetToken.count({ where: active })).toBe(1);
    expect(await db.emailVerificationToken.count({ where: active })).toBe(1);
  });

  it("verifies email once, invalidates a prior verification token, and rejects expiry", async () => {
    const account = email();
    await register(request("/register", { name: "Verify User", email: account, password: strongPassword, requestedRole: "CUSTOMER" }));
    const oldToken = outbox.findLast(item => item.kind === "verify")!.token;
    await resendVerification(request("/verify-request", { email: account }));
    const token = outbox.findLast(item => item.kind === "verify")!.token;
    const storedToken = await db.emailVerificationToken.findUniqueOrThrow({ where: { tokenHash: hashOpaqueToken(token) } });
    expect(storedToken.tokenHash).not.toBe(token);
    expect(storedToken.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect((await db.emailVerificationToken.findUniqueOrThrow({ where: { tokenHash: hashOpaqueToken(oldToken) } })).usedAt).not.toBeNull();
    expect((await verifyEmail(request("/verify", { token: oldToken }))).status).toBe(400);
    const verified = await verifyEmail(request("/verify", { token }));
    expect(verified.status).toBe(200);
    expect(JSON.stringify(await verified.json())).not.toContain(token);
    expect((await db.user.findUniqueOrThrow({ where: { email: account } })).emailVerifiedAt).not.toBeNull();
    expect((await verifyEmail(request("/verify", { token }))).status).toBe(400);

    const expiredAccount = email();
    await register(request("/register", { name: "Expired Verify", email: expiredAccount, password: strongPassword, requestedRole: "CUSTOMER" }));
    const expiredToken = outbox.findLast(item => item.kind === "verify")!.token;
    await db.emailVerificationToken.update({ where: { tokenHash: hashOpaqueToken(expiredToken) }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await verifyEmail(request("/verify", { token: expiredToken }))).status).toBe(400);
  });

  it("rate limits register, login, reset request, and reset confirmation", async () => {
    const account = email();
    await primeAccountLimit(account);
    expect((await register(request("/register", { name: "Limited", email: account, password: strongPassword, requestedRole: "CUSTOMER" }))).status).toBe(429);
    await db.authRateLimit.deleteMany();
    await primeAccountLimit(account);
    expect((await login(request("/login", { email: account, password: strongPassword }))).status).toBe(429);
    await db.authRateLimit.deleteMany();
    await primeAccountLimit(account);
    expect((await resetRequest(request("/reset-request", { email: account }))).status).toBe(200);
    await db.authRateLimit.deleteMany();
    const resetToken = "A".repeat(43);
    await primeAccountLimit(resetToken);
    expect((await resetConfirm(request("/reset-confirm", { token: resetToken, password: strongPassword }))).status).toBe(429);
  });
});

describe("Phase 2A role and café isolation", () => {
  it("denies USER on admin routes and normalizes café B resources to 404", async () => {
    const cafeA = await db.cafe.create({ data: { slug: randomUUID(), name: "A", city: "Test", address: "A" } });
    const cafeB = await db.cafe.create({ data: { slug: randomUUID(), name: "B", city: "Test", address: "B" } });
    const owner = await createFixtureUser("Owner A");
    const customer = await createFixtureUser("Order customer");
    await db.accountApplication.create({ data: { userId: customer.id, requestedRole: "CUSTOMER", status: "APPROVED" } });
    await db.cafeMembership.create({ data: { userId: owner.id, cafeId: cafeA.id, role: Role.OWNER } });
    const ownerToken = await createSessionToken(owner.id);
    const customerToken = await createSessionToken(customer.id);
    expect((await adminVerify(request("/verify", { verified: true }, auth(ownerToken)), routeParams(cafeA.id))).status).toBe(403);
    expect((await manageCafe(request("/manage", { action: "newCategory", name: "Hidden" }, auth(ownerToken)), routeParams(cafeB.id))).status).toBe(404);
    const order = await db.order.create({ data: { cafeId: cafeB.id, customerId: customer.id, idempotencyKey: randomUUID(), subtotalMinor: 100, totalMinor: 100 } });
    expect((await getOrder(request(`/orders/${order.id}`, undefined, auth(ownerToken)), routeParams(order.id))).status).toBe(404);
    expect((await patchOrder(request(`/orders/${order.id}`, { action: "transition", status: "ACCEPTED" }, auth(ownerToken), "PATCH"), routeParams(order.id))).status).toBe(404);
    expect((await getOrder(request(`/orders/${order.id}`, undefined, auth(customerToken)), routeParams(order.id))).status).toBe(200);
  });

  it("limits KITCHEN and WAITER to their café and denies MANAGER order changes", async () => {
    const cafeA = await db.cafe.create({ data: { slug: randomUUID(), name: "Role A", city: "Test", address: "A" } });
    const cafeB = await db.cafe.create({ data: { slug: randomUUID(), name: "Role B", city: "Test", address: "B" } });
    const kitchen = await createFixtureUser("Kitchen A");
    const waiter = await createFixtureUser("Waiter A");
    const manager = await createFixtureUser("Manager A");
    const customer = await createFixtureUser("Customer");
    await db.accountApplication.create({ data: { userId: customer.id, requestedRole: "CUSTOMER", status: "APPROVED" } });
    await db.cafeMembership.createMany({ data: [
      { userId: kitchen.id, cafeId: cafeA.id, role: Role.KITCHEN },
      { userId: waiter.id, cafeId: cafeA.id, role: Role.WAITER },
      { userId: manager.id, cafeId: cafeA.id, role: Role.MANAGER },
    ] });
    const category = await db.menuCategory.create({ data: { cafeId: cafeA.id, name: "Orders" } });
    const item = await db.menuItem.create({ data: { cafeId: cafeA.id, categoryId: category.id, name: "Coffee", priceMinor: 100 } });
    const ownOrder = await db.order.create({ data: { cafeId: cafeA.id, customerId: customer.id, idempotencyKey: randomUUID(), subtotalMinor: 100, totalMinor: 100 } });
    const otherOrder = await db.order.create({ data: { cafeId: cafeB.id, customerId: customer.id, idempotencyKey: randomUUID(), subtotalMinor: 100, totalMinor: 100 } });
    const kitchenToken = await createSessionToken(kitchen.id);
    const waiterToken = await createSessionToken(waiter.id);
    const managerToken = await createSessionToken(manager.id);

    expect((await getOrder(request(`/orders/${ownOrder.id}`, undefined, auth(kitchenToken)), routeParams(ownOrder.id))).status).toBe(200);
    expect((await getOrder(request(`/orders/${otherOrder.id}`, undefined, auth(kitchenToken)), routeParams(otherOrder.id))).status).toBe(404);
    expect((await patchOrder(request(`/orders/${otherOrder.id}`, { action: "transition", status: "ACCEPTED" }, auth(kitchenToken), "PATCH"), routeParams(otherOrder.id))).status).toBe(404);
    expect((await getOrder(request(`/orders/${ownOrder.id}`, undefined, auth(waiterToken)), routeParams(ownOrder.id))).status).toBe(403);
    expect((await getOrder(request(`/orders/${otherOrder.id}`, undefined, auth(waiterToken)), routeParams(otherOrder.id))).status).toBe(404);
    expect((await patchOrder(request(`/orders/${otherOrder.id}`, { action: "transition", status: "ACCEPTED" }, auth(waiterToken), "PATCH"), routeParams(otherOrder.id))).status).toBe(404);
    expect((await patchOrder(request(`/orders/${ownOrder.id}`, { action: "transition", status: "ACCEPTED", expectedStatus: "PENDING" }, auth(waiterToken), "PATCH"), routeParams(ownOrder.id))).status).toBe(403);
    expect((await staffOrders(request("/staff", undefined, auth(kitchenToken)))).status).toBe(200);
    expect((await staffOrders(request("/staff", undefined, auth(waiterToken)))).status).toBe(403);
    expect((await manageCafe(request("/manage", { action: "newCategory", name: "Kitchen blocked" }, auth(kitchenToken)), routeParams(cafeA.id))).status).toBe(403);
    expect((await manageCafe(request("/manage", { action: "newCategory", name: "Waiter blocked" }, auth(waiterToken)), routeParams(cafeA.id))).status).toBe(403);

    expect((await manageCafe(request("/manage", { action: "profile", description: "Manager change", address: "1 Main Street", city: "Test", quiet: "UNKNOWN", wifi: "UNKNOWN", outdoorSeating: "UNKNOWN", accessible: "UNKNOWN" }, auth(managerToken)), routeParams(cafeA.id))).status).toBe(403);
    expect((await manageCafe(request("/manage", { action: "newCategory", name: "Manager menu" }, auth(managerToken)), routeParams(cafeA.id))).status).toBe(403);
    expect((await manageCafe(request("/manage", { action: "pickupSettings", timezone: "UTC", pickupEnabled: true }, auth(managerToken)), routeParams(cafeA.id))).status).toBe(403);
    expect((await manageCafe(request("/manage", { action: "daySchedule", dayOfWeek: 1, closed: false, openMinute: 540, closeMinute: 1020 }, auth(managerToken)), routeParams(cafeA.id))).status).toBe(403);
    expect((await staffOrders(request("/staff", undefined, auth(managerToken)))).status).toBe(200);
    const managerPatch = request(`/orders/${ownOrder.id}`, { action: "transition", status: "ACCEPTED", expectedStatus: "PENDING" }, auth(managerToken), "PATCH");
    expect((await patchOrder(managerPatch, routeParams(ownOrder.id))).status).toBe(403);
    const managerSettle = request(`/orders/${ownOrder.id}`, { action: "settle" }, auth(managerToken), "PATCH");
    expect((await patchOrder(managerSettle, routeParams(ownOrder.id))).status).toBe(403);
    const managerHandoff = request(`/orders/${ownOrder.id}`, { action: "transition", status: "COMPLETED" }, auth(managerToken), "PATCH");
    expect((await patchOrder(managerHandoff, routeParams(ownOrder.id))).status).toBe(403);
  });
});
