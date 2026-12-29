import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { seedDevelopment } from "../../prisma/fixtures";
import { PrismaClient } from "@prisma/client";
import { requireTestDatabase } from "./environment";
requireTestDatabase();
const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (name: string) => jar.has(name) ? { value: jar.get(name) } : undefined, set: (name: string, value: string) => jar.set(name, value), delete: (name: string) => jar.delete(name) }) }));
import { POST as register } from "../app/api/auth/register/route";
import { POST as login } from "../app/api/auth/login/route";
import { POST as logout } from "../app/api/auth/logout/route";
import { POST as manage } from "../app/api/cafes/[id]/manage/route";
import { POST as verify } from "../app/api/admin/cafes/[id]/verify/route";
import { GET as staff } from "../app/api/staff/orders/route";
import { createSessionToken, currentUser } from "./auth";
const db = new PrismaClient();
const password = () => randomBytes(24).toString("base64url");
const request = (path: string, body?: unknown, headers: Record<string, string> = {}) => new Request("http://localhost" + path, { method: body === undefined ? "GET" : "POST", headers: { "content-type": "application/json", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
beforeEach(async () => { jar.clear(); await db.authRateLimit.deleteMany(); });
afterEach(() => vi.unstubAllEnvs());
afterAll(() => db.$disconnect());
describe("Stage A auth and transport", () => {
  it("register login logout revokes copied cookie and bearer", async () => {
    const email = randomUUID() + "@test.invalid", secret = password();
    expect((await register(request("/register", { name: "Test", email, password: secret, requestedRole: "CUSTOMER" }))).status).toBe(202);
    const user = await db.user.findUniqueOrThrow({ where: { email } });
    expect(user.passwordHash).not.toBe(secret);
    expect((await login(request("/login", { email, password: secret }))).status).toBe(200);
    const cookie = jar.get("cafehub_session")!;
    const mobileLogin = await login(request("/login", { email, password: secret, client: "mobile" }));
    expect(mobileLogin.status).toBe(200);
    const bearer = (await mobileLogin.json()).token as string;
    expect(await currentUser(request("/", undefined, { authorization: "Bearer " + bearer }))).not.toBeNull();
    await logout(request("/logout", {}, { cookie: "cafehub_session=" + cookie }));
    expect(await currentUser(request("/", undefined, { authorization: "Bearer " + bearer }))).toBeNull();
    expect(await currentUser(request("/", undefined, { cookie: "cafehub_session=" + cookie }))).toBeNull();
  });
  it("throttles repeated failures with generic response", async () => {
    const email = randomUUID() + "@test.invalid";
    for (let i = 0; i < 5; i++) expect((await login(request("/login", { email, password: "wrong" }))).status).toBe(401);
    const result = await login(request("/login", { email, password: "wrong" }));
    expect(result.status).toBe(429); expect(await result.json()).toEqual({ error: "Unable to authenticate. Try again later." });
  });
  it("register shares the account limit", async () => {
    const email = randomUUID() + "@test.invalid";
    for (let i = 0; i < 5; i++) await login(request("/login", { email, password: "wrong" }));
    expect((await register(request("/register", { email, name: "Test", password: password() }))).status).toBe(429);
  });
  it("IP limit cannot be bypassed with untrusted forwarded headers", async () => {
    const key = createHash("sha256").update("ip:untrusted-direct").digest("hex");
    const windowStart = new Date(Math.floor(Date.now() / 900000) * 900000);
    await db.authRateLimit.create({ data: { key, windowStart, count: 50 } });
    expect((await login(request("/login", { email: randomUUID() + "@test.invalid", password: "wrong" }))).status).toBe(429);
  });
  it.each([register, login])("rejects oversized body before hashing %#", async handler => {
    expect((await handler(request("/auth", { password: "x".repeat(5000) }))).status).toBe(413);
    expect(await db.authRateLimit.count()).toBe(0);
  });
  it.each(["OWNER", "KITCHEN", "WAITER", "MANAGER", "CUSTOMER", "USER", "ADMIN"])("cookie and bearer route matrix for %s", async role => {
    const user = await db.user.create({ data: { name: role, email: randomUUID() + "@test.invalid", passwordHash: "fixture", ...(role === "ADMIN" ? { platformRole: "ADMIN" } : {}) } });
    if (role === "ADMIN") await db.platformPermission.create({ data: { userId: user.id, permission: "CAFES_VERIFY", grantedById: "stage-a-test" } });
    const cafe = await db.cafe.create({ data: { slug: randomUUID(), name: "Test", city: "Test", address: "Test" } });
    if (["OWNER", "KITCHEN", "WAITER", "MANAGER"].includes(role)) await db.cafeMembership.create({ data: { userId: user.id, cafeId: cafe.id, role: role as "OWNER" | "KITCHEN" | "WAITER" | "MANAGER" } });
    const token = await createSessionToken(user.id), params = { params: Promise.resolve({ id: cafe.id }) };
    for (const headers of ([{ authorization: "Bearer " + token }, { cookie: "cafehub_session=" + token }] as Record<string, string>[])) {
      expect((await manage(request("/manage", { action: "newCategory", name: "Test" }, headers), params)).status).toBe(role === "OWNER" ? 201 : ["KITCHEN", "WAITER", "MANAGER"].includes(role) ? 403 : 404);
      expect((await verify(request("/verify", { action: "verify", reason: "Stage A verification fixture." }, headers), params)).status).toBe(role === "ADMIN" ? 200 : 403);
      expect((await staff(request("/staff", undefined, headers))).status).toBe(["OWNER", "KITCHEN", "MANAGER"].includes(role) ? 200 : role === "WAITER" ? 403 : 404);
    }
  });
  it("production seed refuses before touching data", async () => {
    const count = await db.user.count();
    vi.stubEnv("NODE_ENV", "production");
    await expect(seedDevelopment(db)).rejects.toThrow("Development seed requires");
    expect(await db.user.count()).toBe(count);
  });
  it("seed twice preserves edited fixture values", async () => {
    const run = () => seedDevelopment(db);
    await run();
    const cafe = await db.cafe.update({ where: { slug: "roshan-house" }, data: { description: "edited", verified: false, published: false, pickupEnabled: false, timezone: "UTC" } });
    const admin = await db.user.update({ where: { email: "admin@cafehub.test" }, data: { platformRole: "USER" } });
    await db.cafeMembership.deleteMany({ where: { cafeId: cafe.id, role: "KITCHEN" } });
    await db.cafeOpeningHour.updateMany({ where: { cafeId: cafe.id }, data: { openMinute: 600 } });
    await db.menuItem.update({ where: { id: "roshan-house-cardamom-latte" }, data: { priceMinor: 123, available: false } });
    await run();
    expect(await db.cafe.findUnique({ where: { slug: "roshan-house" } })).toMatchObject({ description: "edited", verified: false, published: false, pickupEnabled: false, timezone: "UTC" });
    expect(await db.user.findUniqueOrThrow({ where: { id: admin.id } })).toMatchObject({ platformRole: "USER" });
    expect(await db.cafeMembership.count({ where: { cafeId: cafe.id, role: "KITCHEN" } })).toBe(0);
    expect(await db.cafeOpeningHour.count({ where: { cafeId: cafe.id, openMinute: 600 } })).toBe(7);
    expect(await db.menuItem.findUnique({ where: { id: "roshan-house-cardamom-latte" } })).toMatchObject({ priceMinor: 123, available: false });
  });
});
