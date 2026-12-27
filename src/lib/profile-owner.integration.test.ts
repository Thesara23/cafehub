import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { requireTestDatabase } from "./environment";

requireTestDatabase();
import { GET as getProfile, PATCH as patchProfile } from "../app/api/account/profile/route";
import { POST as login } from "../app/api/auth/login/route";
import { POST as manageCafe } from "../app/api/cafes/[id]/manage/route";
import { createSessionToken } from "./auth";
import { provisionCafeOwner } from "./owner-provisioning";

const db = new PrismaClient();
const password = "CafeHub-test-owner-password-2045";
const uniqueEmail = () => `profile-owner-${randomUUID()}@test.invalid`;
const request = (path: string, body?: unknown, token?: string, method?: string) => new Request(`http://localhost${path}`, {
  method: method ?? (body === undefined ? "GET" : "POST"),
  headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...(token ? { authorization: `Bearer ${token}` } : {}) },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

async function createCafe(name = "Profile Test Café") {
  const slug = `profile-${randomUUID()}`;
  return db.cafe.create({ data: { slug, name, city: "Test", address: "Test address" } });
}

async function createUser(name = "Profile Test User", email = uniqueEmail()) {
  return db.user.create({ data: { name, email, passwordHash: "fixture-only" } });
}

beforeEach(async () => { vi.unstubAllEnvs(); await db.authRateLimit.deleteMany(); });
afterAll(async () => { vi.unstubAllEnvs(); await db.$disconnect(); });

describe("development café owner setup", () => {
  it("creates a verified OWNER account for the selected café and the account can log in", async () => {
    const cafe = await createCafe("Owner Login Café");
    const email = uniqueEmail();
    const result = await provisionCafeOwner({ email, displayName: "Manual Owner", cafeSlug: cafe.slug, password });
    const user = await db.user.findUniqueOrThrow({ where: { id: result.userId } });
    expect(user.emailVerifiedAt).toBeInstanceOf(Date);
    expect(user.platformRole).toBe("USER");
    expect(user.passwordHash).toMatch(/^\$argon2id\$/);
    expect(await db.cafeMembership.findMany({ where: { userId: user.id }, select: { cafeId: true, role: true } })).toEqual([{ cafeId: cafe.id, role: "OWNER" }]);
    const response = await login(request("/api/auth/login", { email, password, client: "mobile" }));
    expect(response.status).toBe(200);
    expect((await response.json()).token).toEqual(expect.any(String));
  });

  it("refuses a duplicate email unless add-membership is explicitly requested", async () => {
    const cafe = await createCafe();
    const email = uniqueEmail();
    await provisionCafeOwner({ email, displayName: "Owner", cafeSlug: cafe.slug, password });
    await expect(provisionCafeOwner({ email, displayName: "Replacement", cafeSlug: cafe.slug, password: "different-password-value" })).rejects.toMatchObject({ code: "DUPLICATE_EMAIL" });
    expect(await db.user.count({ where: { email } })).toBe(1);
    expect(await db.cafeMembership.count({ where: { user: { email } } })).toBe(1);
  });

  it("adds a second café membership without changing the existing password", async () => {
    const firstCafe = await createCafe("Owner café one");
    const secondCafe = await createCafe("Owner café two");
    const email = uniqueEmail();
    const created = await provisionCafeOwner({ email, displayName: "Two Café Owner", cafeSlug: firstCafe.slug, password });
    const before = await db.user.findUniqueOrThrow({ where: { email }, select: { passwordHash: true } });
    const added = await provisionCafeOwner({ email, displayName: "Ignored display name", cafeSlug: secondCafe.slug, addMembership: true });
    const after = await db.user.findUniqueOrThrow({ where: { email }, select: { passwordHash: true } });
    expect(added.userId).toBe(created.userId);
    expect(after.passwordHash).toBe(before.passwordHash);
    expect(await db.cafeMembership.count({ where: { userId: created.userId, role: "OWNER" } })).toBe(2);
    expect((await login(request("/api/auth/login", { email, password, client: "mobile" }))).status).toBe(200);
  });

  it("refuses to create an owner in production mode", async () => {
    const cafe = await createCafe();
    const email = uniqueEmail();
    vi.stubEnv("NODE_ENV", "production");
    await expect(provisionCafeOwner({ email, displayName: "Blocked Owner", cafeSlug: cafe.slug, password })).rejects.toMatchObject({ code: "PRODUCTION" });
    expect(await db.user.findUnique({ where: { email } })).toBeNull();
  });

  it("does not let an owner manage another café", async () => {
    const ownedCafe = await createCafe("Assigned Café");
    const otherCafe = await createCafe("Unassigned Café");
    const owner = await provisionCafeOwner({ email: uniqueEmail(), displayName: "Scoped Owner", cafeSlug: ownedCafe.slug, password });
    const token = await createSessionToken(owner.userId);
    const response = await manageCafe(request(`/api/cafes/${otherCafe.id}/manage`, { action: "newCategory", name: "Blocked" }, token), { params: Promise.resolve({ id: otherCafe.id }) });
    expect([403, 404]).toContain(response.status);
    expect(await db.menuCategory.count({ where: { cafeId: otherCafe.id } })).toBe(0);
  });
});

describe("authenticated profile API", () => {
  it("returns only the requesting user's profile fields", async () => {
    const owner = await createUser("Visible Account", "visible-profile@test.invalid");
    const other = await createUser("Private Account", "private-profile@test.invalid");
    const token = await createSessionToken(owner.id);
    const response = await getProfile(request("/api/account/profile", undefined, token));
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body).toMatchObject({ id: owner.id, displayName: owner.name, email: owner.email, emailVerified: false, platformRole: "USER", avatarUrl: null, memberships: [] });
    expect(Object.keys(body).sort()).toEqual(["avatarUrl", "displayName", "email", "emailVerified", "id", "memberships", "platformRole"].sort());
    expect(JSON.stringify(body)).not.toContain(other.email);
    expect(JSON.stringify(body)).not.toContain("passwordHash");
  });

  it("updates a valid display name", async () => {
    const user = await createUser("Before Name");
    const token = await createSessionToken(user.id);
    const response = await patchProfile(request("/api/account/profile", { displayName: "  Updated Name  " }, token, "PATCH"));
    expect(response.status).toBe(200);
    expect((await response.json()).displayName).toBe("Updated Name");
    expect((await db.user.findUniqueOrThrow({ where: { id: user.id } })).name).toBe("Updated Name");
  });

  it.each([
    ["empty name", { displayName: "   " }],
    ["name over 60 characters", { displayName: "x".repeat(61) }],
    ["unknown field", { displayName: "Allowed", platformRole: "ADMIN" }],
    ["email change", { displayName: "Allowed", email: "changed@test.invalid" }],
    ["role change", { displayName: "Allowed", role: "ADMIN" }],
  ])("rejects %s without changing protected fields", async (_caseName, body) => {
    const user = await createUser("Protected Original");
    const token = await createSessionToken(user.id);
    expect((await patchProfile(request("/api/account/profile", body, token, "PATCH"))).status).toBe(400);
    expect(await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { name: true, email: true, platformRole: true } })).toEqual({ name: "Protected Original", email: user.email, platformRole: "USER" });
  });

  it("returns 401 when logged out", async () => {
    expect((await getProfile(request("/api/account/profile"))).status).toBe(401);
    expect((await patchProfile(request("/api/account/profile", { displayName: "New name" }, undefined, "PATCH"))).status).toBe(401);
  });

  it("lists all and only the memberships stored for the user, including two cafés", async () => {
    const user = await createUser("Multi Café User");
    const first = await createCafe("Alpha Profile Café");
    const second = await createCafe("Beta Profile Café");
    await db.cafeMembership.createMany({ data: [
      { userId: user.id, cafeId: first.id, role: "OWNER" },
      { userId: user.id, cafeId: second.id, role: "WAITER" },
    ] });
    const token = await createSessionToken(user.id);
    const response = await getProfile(request("/api/account/profile", undefined, token));
    expect((await response.json()).memberships).toEqual([
      { cafeId: first.id, cafeName: first.name, cafeSlug: first.slug, role: "OWNER" },
      { cafeId: second.id, cafeName: second.name, cafeSlug: second.slug, role: "WAITER" },
    ]);
  });
});
