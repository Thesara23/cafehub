import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { requireTestDatabase } from "./environment";
requireTestDatabase();
const sent = vi.hoisted(() => [] as string[]);
const cookieJar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (name: string) => cookieJar.has(name) ? { value: cookieJar.get(name) } : undefined, set: (name: string, value: string) => cookieJar.set(name, value), delete: (name: string) => cookieJar.delete(name) }) }));
vi.mock("./identity/email-sender", () => ({ createEmailSender: () => ({
  sendVerification: async () => {},
  sendPasswordReset: async ({ email }: { email: string }) => { sent.push(email); },
}) }));
import { POST as register } from "../app/api/auth/register/route";
import { POST as login } from "../app/api/auth/login/route";
import { POST as resetRequest } from "../app/api/auth/password-reset/request/route";
import { resetRequestMessage } from "./identity/messages";

const db = new PrismaClient();
const request = (path: string, body: unknown) => new Request("http://localhost:3000/api/auth/" + path, {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
});
const email = () => randomUUID() + "@identity-fix.test";
beforeEach(async () => { sent.length = 0; cookieJar.clear(); await db.authRateLimit.deleteMany(); });
afterAll(() => db.$disconnect());

describe("Phase 2A browser-facing regression routes", () => {
  it("returns a generic 409 for case-variant duplicate registration without creating another account", async () => {
    const account = email();
    const body = { name: "Case regression", email: account.toUpperCase(), password: "Fixture-password-case-2034", requestedRole: "CUSTOMER" };
    expect((await register(request("register", body))).status).toBe(202);
    const duplicate = await register(request("register", { ...body, email: account }));
    expect(duplicate.status).toBe(409);
    expect(await duplicate.json()).toEqual({ error: "Unable to create an account with those details. Try signing in or resetting your password." });
    expect(await db.user.count({ where: { email: { equals: account, mode: "insensitive" } } })).toBe(1);
  });

  it("enforces email case uniqueness at the database boundary", async () => {
    const account = email();
    await db.user.create({ data: { name: "Database case regression", email: account, passwordHash: "fixture-only" } });
    await expect(db.user.create({ data: { name: "Duplicate", email: account.toUpperCase(), passwordHash: "fixture-only" } })).rejects.toMatchObject({ code: "P2002" });
  });

  it("returns 429 with Retry-After on the sixth failed browser login even when email case changes", async () => {
    const account = email();
    await db.user.create({ data: { name: "Limit regression", email: account, passwordHash: "fixture-only" } });
    for (let attempt = 0; attempt < 5; attempt++) {
      expect((await login(request("login", { email: attempt % 2 ? account.toUpperCase() : account, password: "Incorrect-fixture-password" }))).status).toBe(401);
    }
    const limited = await login(request("login", { email: account, password: "Incorrect-fixture-password" }));
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(Number(limited.headers.get("Retry-After"))).toBeLessThanOrEqual(900);
    expect(await limited.json()).toEqual({ error: "Unable to authenticate. Try again later." });
  });

  it("returns identical 200 status, body and headers for real, missing and throttled reset requests", async () => {
    const account = email();
    const user = await db.user.create({ data: { name: "Reset regression", email: account, passwordHash: "fixture-only" } });
    const real = await resetRequest(request("password-reset/request", { email: account }));
    const missing = await resetRequest(request("password-reset/request", { email: email() }));
    const key = createHash("sha256").update("account:" + account).digest("hex");
    await db.authRateLimit.updateMany({ where: { key }, data: { count: 5 } });
    const started = performance.now();
    const limited = await resetRequest(request("password-reset/request", { email: account }));
    expect(performance.now() - started).toBeGreaterThan(20);
    for (const response of [real, missing, limited]) {
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ message: resetRequestMessage });
      expect(Object.fromEntries(response.headers)).toEqual(Object.fromEntries(real.headers));
      expect(response.headers.has("Retry-After")).toBe(false);
    }
    expect(sent).toEqual([account]);
    expect(await db.passwordResetToken.count({ where: { userId: user.id } })).toBe(1);
  });
});
