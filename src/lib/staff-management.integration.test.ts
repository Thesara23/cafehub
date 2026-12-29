import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { PrismaClient, type Role } from "@prisma/client";
import { requireTestDatabase } from "./environment";

requireTestDatabase();
import { GET as listStaff, POST as addStaff } from "../app/api/owner/cafes/[cafeId]/staff/route";
import { PATCH as changeStaff, DELETE as removeStaff } from "../app/api/owner/cafes/[cafeId]/staff/[membershipId]/route";
import { GET as staffOrders } from "../app/api/staff/orders/route";
import { createSessionToken } from "./auth";

const db = new PrismaClient();
const request = (path: string, token?: string, body?: unknown, method = body === undefined ? "GET" : "POST") => new Request(`http://localhost${path}`, {
  method,
  headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body === undefined ? {} : { "content-type": "application/json" }) },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});
const cafeContext = (cafeId: string) => ({ params: Promise.resolve({ cafeId }) });
const membershipContext = (cafeId: string, membershipId: string) => ({ params: Promise.resolve({ cafeId, membershipId }) });

async function createCafe(name = "Staff Café") {
  return db.cafe.create({ data: { slug: `staff-${randomUUID()}`, name, address: "Test address", city: "Test" } });
}
async function createUser(name = "Staff Test", approvalStatus: "APPROVED" | "PENDING" = "APPROVED") {
  const user = await db.user.create({ data: { name, email: `staff-${randomUUID()}@test.invalid`, passwordHash: "fixture-only", approvalStatus } });
  return { user, token: await createSessionToken(user.id) };
}
async function addMembership(cafeId: string, userId: string, role: Role) {
  return db.cafeMembership.create({ data: { cafeId, userId, role } });
}
async function addStaffRequest(cafeId: string, token: string, email: string, role: string = "KITCHEN") {
  return addStaff(request(`/api/owner/cafes/${cafeId}/staff`, token, { email, role }, "POST"), cafeContext(cafeId));
}

beforeEach(async () => { vi.unstubAllEnvs(); await db.authRateLimit.deleteMany(); });
afterAll(async () => { vi.unstubAllEnvs(); await db.$disconnect(); });

describe("café staff management routes", () => {
  it("lets an owner list and add staff; the new kitchen member sees only that café's queue", async () => {
    const owner = await createUser("Café A Owner");
    const cafeA = await createCafe("Café A");
    const cafeB = await createCafe("Café B");
    await addMembership(cafeA.id, owner.user.id, "OWNER");
    const target = await createUser("Kitchen Staff");
    const addResponse = await addStaffRequest(cafeA.id, owner.token, target.user.email, "KITCHEN");
    expect(addResponse.status).toBe(201);
    const added = (await addResponse.json()).member;
    expect(added).toMatchObject({ userId: target.user.id, email: target.user.email, role: "KITCHEN" });
    expect(added.joinedAt).toEqual(expect.any(String));
    const listed = await listStaff(request(`/api/owner/cafes/${cafeA.id}/staff`, owner.token), cafeContext(cafeA.id));
    expect(listed.status).toBe(200);
    expect((await listed.json()).members.map((member: { role: string; userId: string }) => [member.role, member.userId])).toContainEqual(["KITCHEN", target.user.id]);
    await db.order.create({ data: { cafeId: cafeA.id, customerId: owner.user.id, idempotencyKey: randomUUID(), subtotalMinor: 1200, totalMinor: 1200 } });
    await db.order.create({ data: { cafeId: cafeB.id, customerId: owner.user.id, idempotencyKey: randomUUID(), subtotalMinor: 900, totalMinor: 900 } });
    const queue = await staffOrders(request("/api/staff/orders", target.token));
    expect(queue.status).toBe(200);
    const orders = await queue.json();
    expect(orders).toHaveLength(1);
    expect(orders[0]).toMatchObject({ cafeId: cafeA.id, canPrepare: true, canReject: false, canSettle: false, canViewReceipt: false, paymentStatus: null, totalMinor: null });
    expect(orders[0]).not.toHaveProperty("customerId");
  });

  it("returns 404 for café B staff routes when the caller belongs only to café A", async () => {
    const ownerA = await createUser("A Owner");
    const cafeA = await createCafe("Café A private");
    const cafeB = await createCafe("Café B private");
    await addMembership(cafeA.id, ownerA.user.id, "OWNER");
    const target = await createUser("B Staff");
    const membership = await addMembership(cafeB.id, target.user.id, "WAITER");
    expect((await listStaff(request(`/api/owner/cafes/${cafeB.id}/staff`, ownerA.token), cafeContext(cafeB.id))).status).toBe(404);
    expect((await addStaffRequest(cafeB.id, ownerA.token, target.user.email)).status).toBe(404);
    expect((await changeStaff(request(`/api/owner/cafes/${cafeB.id}/staff/${membership.id}`, ownerA.token, { role: "MANAGER" }, "PATCH"), membershipContext(cafeB.id, membership.id))).status).toBe(404);
    expect((await removeStaff(request(`/api/owner/cafes/${cafeB.id}/staff/${membership.id}`, ownerA.token, undefined, "DELETE"), membershipContext(cafeB.id, membership.id))).status).toBe(404);
    expect((await db.cafeMembership.findUniqueOrThrow({ where: { id: membership.id } })).role).toBe("WAITER");
  });

  it("lets a manager list staff but forbids add, change, and remove", async () => {
    const owner = await createUser("Owner");
    const manager = await createUser("Manager");
    const staff = await createUser("Kitchen");
    const cafe = await createCafe();
    await addMembership(cafe.id, owner.user.id, "OWNER");
    await addMembership(cafe.id, manager.user.id, "MANAGER");
    const member = await addMembership(cafe.id, staff.user.id, "KITCHEN");
    expect((await listStaff(request(`/api/owner/cafes/${cafe.id}/staff`, manager.token), cafeContext(cafe.id))).status).toBe(200);
    expect((await addStaffRequest(cafe.id, manager.token, (await createUser()).user.email)).status).toBe(403);
    expect((await changeStaff(request(`/api/owner/cafes/${cafe.id}/staff/${member.id}`, manager.token, { role: "WAITER" }, "PATCH"), membershipContext(cafe.id, member.id))).status).toBe(403);
    expect((await removeStaff(request(`/api/owner/cafes/${cafe.id}/staff/${member.id}`, manager.token, undefined, "DELETE"), membershipContext(cafe.id, member.id))).status).toBe(403);
    expect((await db.cafeMembership.findUniqueOrThrow({ where: { id: member.id } })).role).toBe("KITCHEN");
  });

  it("rejects nonexistent and unapproved accounts with clear codes", async () => {
    const owner = await createUser("Owner");
    const cafe = await createCafe();
    await addMembership(cafe.id, owner.user.id, "OWNER");
    const missing = await addStaffRequest(cafe.id, owner.token, "absent-account@test.invalid");
    expect(missing.status).toBe(404);
    expect((await missing.json()).code).toBe("USER_NOT_FOUND");
    const pending = await createUser("Pending", "PENDING");
    const unapproved = await addStaffRequest(cafe.id, owner.token, pending.user.email);
    expect(unapproved.status).toBe(409);
    expect((await unapproved.json()).code).toBe("USER_NOT_APPROVED");
    expect(await db.cafeMembership.count({ where: { cafeId: cafe.id, userId: pending.user.id } })).toBe(0);
  });

  it("does not assign OWNER through POST or PATCH", async () => {
    const owner = await createUser("Owner");
    const target = await createUser("Staff");
    const cafe = await createCafe();
    await addMembership(cafe.id, owner.user.id, "OWNER");
    const post = await addStaffRequest(cafe.id, owner.token, target.user.email, "OWNER");
    expect(post.status).toBe(400);
    expect((await post.json()).code).toBe("OWNER_ROLE_NOT_ALLOWED");
    const membership = await addMembership(cafe.id, target.user.id, "KITCHEN");
    const patch = await changeStaff(request(`/api/owner/cafes/${cafe.id}/staff/${membership.id}`, owner.token, { role: "OWNER" }, "PATCH"), membershipContext(cafe.id, membership.id));
    expect(patch.status).toBe(400);
    expect((await patch.json()).code).toBe("OWNER_ROLE_NOT_ALLOWED");
    expect((await db.cafeMembership.findUniqueOrThrow({ where: { id: membership.id } })).role).toBe("KITCHEN");
  });

  it("protects the café's last owner from removal or demotion", async () => {
    const owner = await createUser("Last Owner");
    const cafe = await createCafe();
    const membership = await addMembership(cafe.id, owner.user.id, "OWNER");
    const removed = await removeStaff(request(`/api/owner/cafes/${cafe.id}/staff/${membership.id}`, owner.token, undefined, "DELETE"), membershipContext(cafe.id, membership.id));
    expect(removed.status).toBe(409);
    expect((await removed.json()).code).toBe("LAST_OWNER_PROTECTED");
    const demoted = await changeStaff(request(`/api/owner/cafes/${cafe.id}/staff/${membership.id}`, owner.token, { role: "MANAGER" }, "PATCH"), membershipContext(cafe.id, membership.id));
    expect(demoted.status).toBe(409);
    expect((await demoted.json()).code).toBe("LAST_OWNER_PROTECTED");
    expect((await db.cafeMembership.findUniqueOrThrow({ where: { id: membership.id } })).role).toBe("OWNER");
  });

  it("writes one audit row for add, role change, and removal", async () => {
    const owner = await createUser("Audited Owner");
    const target = await createUser("Audited Staff");
    const cafe = await createCafe();
    await addMembership(cafe.id, owner.user.id, "OWNER");
    const added = await addStaffRequest(cafe.id, owner.token, target.user.email, "KITCHEN");
    const member = (await added.json()).member;
    expect((await changeStaff(request(`/api/owner/cafes/${cafe.id}/staff/${member.membershipId}`, owner.token, { role: "WAITER" }, "PATCH"), membershipContext(cafe.id, member.membershipId))).status).toBe(200);
    expect((await removeStaff(request(`/api/owner/cafes/${cafe.id}/staff/${member.membershipId}`, owner.token, undefined, "DELETE"), membershipContext(cafe.id, member.membershipId))).status).toBe(200);
    const audits = await db.auditLog.findMany({ where: { actorId: owner.user.id, targetType: "CafeMembership", targetId: member.membershipId }, orderBy: { createdAt: "asc" } });
    expect(audits).toHaveLength(3);
    expect(audits.map(audit => audit.action).sort()).toEqual(["CAFE_STAFF_ADDED", "CAFE_STAFF_REMOVED", "CAFE_STAFF_ROLE_CHANGED"].sort());
    const auditByAction = new Map(audits.map(audit => [audit.action, audit.details]));
    expect(auditByAction.get("CAFE_STAFF_ADDED")).toMatchObject({ cafeId: cafe.id, targetUserId: target.user.id, oldRole: null, newRole: "KITCHEN" });
    expect(auditByAction.get("CAFE_STAFF_ROLE_CHANGED")).toMatchObject({ cafeId: cafe.id, targetUserId: target.user.id, oldRole: "KITCHEN", newRole: "WAITER" });
    expect(auditByAction.get("CAFE_STAFF_REMOVED")).toMatchObject({ cafeId: cafe.id, targetUserId: target.user.id, oldRole: "WAITER", newRole: null });
  });

  it("limits each owner to 20 add-by-email requests per hour", async () => {
    const owner = await createUser("Rate Limited Owner");
    const cafe = await createCafe();
    await addMembership(cafe.id, owner.user.id, "OWNER");
    for (let count = 0; count < 20; count++) expect((await addStaffRequest(cafe.id, owner.token, `missing-${count}@test.invalid`)).status).toBe(404);
    const limited = await addStaffRequest(cafe.id, owner.token, "missing-last@test.invalid");
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toMatch(/^\d+$/);
  });
});
