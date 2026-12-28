import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PrismaClient, PlatformPermissionCode } from "@prisma/client";
import { seedDevelopment } from "../../prisma/fixtures";
import { requireTestDatabase } from "./environment";

requireTestDatabase();
import { POST as verifyCafe } from "../app/api/admin/cafes/[id]/verify/route";
import { GET as searchUsers } from "../app/api/admin/users/route";
import { PATCH as setUserStatus } from "../app/api/admin/users/[id]/status/route";
import { GET as listReports } from "../app/api/admin/moderation/reports/route";
import { POST as decideReport } from "../app/api/admin/moderation/reports/[id]/decision/route";
import { POST as createReport } from "../app/api/reports/route";
import { GET as listAudit } from "../app/api/admin/audit/route";
import { POST as viewOrder } from "../app/api/admin/orders/[id]/view/route";
import { POST as viewMessage } from "../app/api/admin/messages/[id]/view/route";
import { GET as listApplications } from "../app/api/admin/applications/route";
import { POST as decideApplication } from "../app/api/admin/applications/[id]/decision/route";
import { POST as createOwnerCafe } from "../app/api/owner/cafes/route";
import { GET as getCart } from "../app/api/orders/route";
import { POST as login } from "../app/api/auth/login/route";
import { POST as changePassword } from "../app/api/auth/password/change/route";
import { createSessionToken, currentUser } from "./auth";
import { hashPassword } from "./identity/crypto";
import { discoverCafes } from "./catalog";
import { quoteCart } from "./orders";
import { platformAdminService } from "./platform-admin/service";
import { allPlatformPermissions } from "./platform-admin/permissions";

const db = new PrismaClient();
const integrationPassword = "CafeHub-platform-admin-test-password-2045";
const email = () => `platform-admin-${randomUUID()}@test.invalid`;
const permissionValues = {
  "users.manage": PlatformPermissionCode.USERS_MANAGE,
  "applications.review": PlatformPermissionCode.APPLICATIONS_REVIEW,
  "cafes.verify": PlatformPermissionCode.CAFES_VERIFY,
  "moderation.review": PlatformPermissionCode.MODERATION_REVIEW,
  "audit.view": PlatformPermissionCode.AUDIT_VIEW,
  "settings.manage": PlatformPermissionCode.SETTINGS_MANAGE,
  "orders.view_justified": PlatformPermissionCode.ORDERS_VIEW_JUSTIFIED,
  "messages.view_justified": PlatformPermissionCode.MESSAGES_VIEW_JUSTIFIED,
} as const;
type Permission = keyof typeof permissionValues;

function hasPromotionPath(directory: string): boolean {
  if (!existsSync(directory)) return false;
  return readdirSync(directory, { withFileTypes: true }).some(entry => /promotion/i.test(entry.name) || (entry.isDirectory() && hasPromotionPath(join(directory, entry.name))));
}

function request(path: string, body?: unknown, token?: string, method?: string) {
  return new Request(`http://localhost${path}`, {
    method: method ?? (body === undefined ? "GET" : "POST"),
    headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...(token ? { authorization: `Bearer ${token}` } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

async function createUser(name = "Platform test user", account = email(), role: "USER" | "ADMIN" = "USER") {
  return db.user.create({ data: { name, email: account, passwordHash: "fixture-only", platformRole: role } });
}

async function createAdmin(permissions: Permission[] = []) {
  const user = await createUser("Scoped platform admin", email(), "ADMIN");
  if (permissions.length) await db.platformPermission.createMany({ data: permissions.map(permission => ({ userId: user.id, permission: permissionValues[permission], grantedById: "platform-admin-test" })) });
  return { user, token: await createSessionToken(user.id) };
}

async function createCafe(name = "Platform Test Café", options: { published?: boolean; verified?: boolean } = {}) {
  return db.cafe.create({ data: { slug: `platform-${randomUUID()}`, name, city: "Test", address: "Test address", published: options.published ?? false, verified: options.verified ?? false } });
}

beforeEach(async () => { vi.unstubAllEnvs(); await db.authRateLimit.deleteMany(); });
afterAll(async () => { vi.unstubAllEnvs(); await db.$disconnect(); });

describe("platform permission guard", () => {
  it("keeps settings and promotions unavailable and settings out of the admin grant list", () => {
    expect(allPlatformPermissions).not.toContain("settings.manage");
    expect(allPlatformPermissions).not.toContain("orders.override");
    expect(existsSync("src/app/api/admin/settings")).toBe(false);
    expect(existsSync("src/app/admin/settings")).toBe(false);
    expect(hasPromotionPath("src/app")).toBe(false);
  });

  it("rejects normal users and role-only admins on every admin API route", async () => {
    const normal = await createUser("Ordinary account");
    const roleOnlyAdmin = await createUser("Role-only admin", email(), "ADMIN");
    const cases = [
      (token: string) => verifyCafe(request("/api/admin/cafes/missing/verify", { action: "verify", reason: "Valid reason for test." }, token), { params: Promise.resolve({ id: "missing" }) }),
      (token: string) => searchUsers(request("/api/admin/users?q=ab", undefined, token)),
      (token: string) => setUserStatus(request("/api/admin/users/missing/status", { action: "suspend", reason: "Valid reason for test." }, token, "PATCH"), { params: Promise.resolve({ id: "missing" }) }),
      (token: string) => listReports(request("/api/admin/moderation/reports", undefined, token)),
      (token: string) => decideReport(request("/api/admin/moderation/reports/missing/decision", { decision: "dismiss", reason: "Valid reason for test." }, token), { params: Promise.resolve({ id: "missing" }) }),
      (token: string) => listAudit(request("/api/admin/audit", undefined, token)),
      (token: string) => viewOrder(request("/api/admin/orders/missing/view", { reason: "Valid reason for test." }, token), { params: Promise.resolve({ id: "missing" }) }),
      (token: string) => viewMessage(request("/api/admin/messages/missing/view", { reason: "Valid reason for test." }, token), { params: Promise.resolve({ id: "missing" }) }),
      (token: string) => listApplications(request("/api/admin/applications", undefined, token)),
      (token: string) => decideApplication(request("/api/admin/applications/missing/decision", { decision: "APPROVED" }, token), { params: Promise.resolve({ id: "missing" }) }),
    ];
    for (const user of [normal, roleOnlyAdmin]) {
      const token = await createSessionToken(user.id);
      for (const call of cases) expect((await call(token)).status).toBe(403);
    }
  });

  it("checks the requested permission even when ADMIN has a different flag", async () => {
    const admin = await createAdmin(["users.manage"]);
    expect((await searchUsers(request("/api/admin/users?q=missing", undefined, admin.token))).status).toBe(200);
    expect((await verifyCafe(request("/verify", { action: "verify", reason: "Permission-specific check." }, admin.token), { params: Promise.resolve({ id: "missing" }) })).status).toBe(403);
    expect((await listApplications(request("/api/admin/applications", undefined, admin.token))).status).toBe(403);
  });

  it("rejects a user-management admin from every other permission-scoped API", async () => {
    const admin = await createAdmin(["users.manage"]);
    const calls = [
      () => verifyCafe(request("/verify", { action: "verify", reason: "Permission-specific check." }, admin.token), { params: Promise.resolve({ id: "missing" }) }),
      () => listReports(request("/api/admin/moderation/reports", undefined, admin.token)),
      () => decideReport(request("/decision", { decision: "dismiss", reason: "Permission-specific check." }, admin.token), { params: Promise.resolve({ id: "missing" }) }),
      () => listAudit(request("/api/admin/audit", undefined, admin.token)),
      () => viewOrder(request("/view", { reason: "Permission-specific check." }, admin.token), { params: Promise.resolve({ id: "missing" }) }),
      () => viewMessage(request("/view", { reason: "Permission-specific check." }, admin.token), { params: Promise.resolve({ id: "missing" }) }),
    ];
    for (const call of calls) expect((await call()).status).toBe(403);
  });

  it("does not grant access to a USER account that happens to have a permission row", async () => {
    const user = await createUser();
    await db.platformPermission.create({ data: { userId: user.id, permission: PlatformPermissionCode.USERS_MANAGE, grantedById: "test" } });
    const token = await createSessionToken(user.id);
    expect((await searchUsers(request("/api/admin/users?q=missing", undefined, token))).status).toBe(403);
  });

  it("requires applications.review and approves or rejects applications with audited decisions", async () => {
    const reviewer = await createAdmin(["applications.review"]);
    const applicant = await db.user.create({ data: { name: "Cafe owner applicant", email: email(), passwordHash: "fixture-only", approvalStatus: "PENDING" } });
    const application = await db.accountApplication.create({ data: { userId: applicant.id, requestedRole: "CAFE_OWNER" } });
    const listed = await listApplications(request("/api/admin/applications", undefined, reviewer.token));
    expect(listed.status).toBe(200);
    expect((await listed.json()).applications).toContainEqual(expect.objectContaining({ id: application.id, requestedRole: "CAFE_OWNER", user: expect.objectContaining({ email: applicant.email }) }));
    const rejectedWithoutReason = await decideApplication(request(`/api/admin/applications/${application.id}/decision`, { decision: "REJECTED", reason: "short" }, reviewer.token), { params: Promise.resolve({ id: application.id }) });
    expect(rejectedWithoutReason.status).toBe(400);
    expect((await db.user.findUniqueOrThrow({ where: { id: applicant.id } })).approvalStatus).toBe("PENDING");
    const decided = await decideApplication(request(`/api/admin/applications/${application.id}/decision`, { decision: "APPROVED", reason: "Application identity reviewed." }, reviewer.token), { params: Promise.resolve({ id: application.id }) });
    expect(decided.status).toBe(200);
    expect(await db.user.findUniqueOrThrow({ where: { id: applicant.id } })).toMatchObject({ approvalStatus: "APPROVED" });
    expect(await db.accountApplication.findUniqueOrThrow({ where: { id: application.id } })).toMatchObject({ status: "APPROVED", decidedById: reviewer.user.id });
    expect(await db.auditLog.findFirst({ where: { actorId: reviewer.user.id, targetId: application.id, action: "ACCOUNT_APPLICATION_APPROVED", reason: "Application identity reviewed." } })).not.toBeNull();
    const approvedToken = await createSessionToken(applicant.id);
    const ownerDraft = await createOwnerCafe(request("/api/owner/cafes", { slug: `application-owner-${randomUUID().slice(0, 8)}`, name: "Approved applicant café", address: "Test address", city: "Test" }, approvedToken));
    expect(ownerDraft.status).toBe(201);

    const rejectedUser = await db.user.create({ data: { name: "Rejected applicant", email: email(), passwordHash: "fixture-only", approvalStatus: "PENDING" } });
    const rejectedApplication = await db.accountApplication.create({ data: { userId: rejectedUser.id, requestedRole: "CUSTOMER" } });
    expect((await decideApplication(request(`/api/admin/applications/${rejectedApplication.id}/decision`, { decision: "REJECTED", reason: "Application details could not be verified." }, reviewer.token), { params: Promise.resolve({ id: rejectedApplication.id }) })).status).toBe(200);
    expect(await db.user.findUniqueOrThrow({ where: { id: rejectedUser.id } })).toMatchObject({ approvalStatus: "REJECTED" });
    const rejectedToken = await createSessionToken(rejectedUser.id);
    const blocked = await getCart(request("/api/orders", undefined, rejectedToken));
    expect(blocked.status).toBe(403);
    expect(await blocked.json()).toMatchObject({ code: "APPROVAL_REJECTED" });
    const passwordChange = await changePassword(request("/api/auth/password/change", { currentPassword: "unused-current-password", newPassword: integrationPassword }, rejectedToken));
    expect(passwordChange.status).toBe(403);
    expect(await passwordChange.json()).toMatchObject({ code: "APPROVAL_REJECTED" });
  });

  it("lets an approved café owner create an unverified draft and blocks customer ordering for that role", async () => {
    const owner = await db.user.create({ data: { name: "Approved café owner", email: email(), passwordHash: "fixture-only", approvalStatus: "APPROVED" } });
    await db.accountApplication.create({ data: { userId: owner.id, requestedRole: "CAFE_OWNER", status: "APPROVED" } });
    const token = await createSessionToken(owner.id);
    const response = await createOwnerCafe(request("/api/owner/cafes", { slug: `owner-${randomUUID().slice(0, 8)}`, name: "Draft Café", address: "Draft address", city: "Test" }, token));
    expect(response.status).toBe(201);
    const cafe = await db.cafe.findUniqueOrThrow({ where: { id: (await response.json()).id } });
    expect(cafe).toMatchObject({ published: false, verified: false, pickupEnabled: false });
    expect(await db.cafeMembership.findFirst({ where: { userId: owner.id, cafeId: cafe.id, role: "OWNER" } })).not.toBeNull();
    const cart = await getCart(request("/api/orders", undefined, token));
    expect(cart.status).toBe(403);
    expect(await cart.json()).toMatchObject({ code: "REQUESTED_ROLE_REQUIRED" });
  });
});

describe("platform admin grant", () => {
  it("creates all seven grantable permissions once and records one system grant audit row", async () => {
    const targetEmail = email();
    const first = await platformAdminService.grantAdmin({ email: targetEmail, create: true, displayName: "New platform admin", password: integrationPassword });
    const user = await db.user.findUniqueOrThrow({ where: { id: first.userId } });
    expect(user.platformRole).toBe("ADMIN");
    expect(user.emailVerifiedAt).toBeInstanceOf(Date);
    expect(user.passwordHash).toMatch(/^\$argon2id\$/);
    expect(await db.platformPermission.count({ where: { userId: user.id, revokedAt: null } })).toBe(7);
    expect(first.platformRole).toBe("ADMIN");
    expect(first.activePermissionCount).toBe(7);
    const second = await platformAdminService.grantAdmin({ email: targetEmail, repair: true, displayName: "Ignored second name", password: "unused-second-password-value" });
    expect(second.changed).toBe(false);
    expect(await db.platformPermission.count({ where: { userId: user.id } })).toBe(7);
    const audits = await db.auditLog.findMany({ where: { targetId: user.id, action: "PLATFORM_ADMIN_GRANTED" } });
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({ actorId: "system:grant-admin", targetType: "User", reason: "Platform administrator grant" });
  });

  it("requires --create for a missing account", async () => {
    await expect(platformAdminService.grantAdmin({ email: email() })).rejects.toMatchObject({ code: "USER_NOT_FOUND" });
  });

  it("reports existing partial grants unchanged without repair, then repairs role and permissions idempotently", async () => {
    const user = await createUser("Partially granted account");
    await db.platformPermission.createMany({ data: [
      { userId: user.id, permission: PlatformPermissionCode.USERS_MANAGE, grantedById: "partial-grant-test" },
      { userId: user.id, permission: PlatformPermissionCode.CAFES_VERIFY, grantedById: "partial-grant-test", revokedAt: new Date() },
    ] });
    await db.user.update({ where: { id: user.id }, data: { approvalStatus: "PENDING" } });

    const reported = await platformAdminService.grantAdmin({ email: user.email });
    expect(reported).toMatchObject({ userId: user.id, platformRole: "USER", activePermissionCount: 1, changed: false });
    expect((await db.user.findUniqueOrThrow({ where: { id: user.id } })).platformRole).toBe("USER");

    const repaired = await platformAdminService.grantAdmin({ email: user.email, repair: true });
    expect(repaired).toMatchObject({ userId: user.id, platformRole: "ADMIN", approvalStatus: "APPROVED", activePermissionCount: 7, changed: true });
    const again = await platformAdminService.grantAdmin({ email: user.email, repair: true });
    expect(again).toMatchObject({ platformRole: "ADMIN", activePermissionCount: 7, changed: false });
    expect(await db.platformPermission.count({ where: { userId: user.id, revokedAt: null } })).toBe(7);
    expect(await db.platformPermission.count({ where: { userId: user.id } })).toBe(7);
    expect(await db.auditLog.count({ where: { targetId: user.id, actorId: "system:grant-admin", action: "PLATFORM_ADMIN_GRANTED" } })).toBe(1);
  });

  it("rejects a weak password without creating the administrator", async () => {
    const targetEmail = email();
    await expect(platformAdminService.grantAdmin({ email: targetEmail, create: true, displayName: "Weak Password Admin", password: "short" })).rejects.toMatchObject({ code: "WEAK_PASSWORD" });
    expect(await db.user.findUnique({ where: { email: targetEmail } })).toBeNull();
  });

  it("refuses a production grant until the target account has two-factor enabled", async () => {
    const user = await createUser("Production target");
    vi.stubEnv("NODE_ENV", "production");
    await expect(platformAdminService.grantAdmin({ email: user.email })).rejects.toMatchObject({ code: "PRODUCTION_2FA_REQUIRED" });
    expect((await db.user.findUniqueOrThrow({ where: { id: user.id } })).platformRole).toBe("USER");
    expect(await db.platformPermission.count({ where: { userId: user.id } })).toBe(0);
  });

  it("allows a production grant when two-factor is already enabled", async () => {
    const user = await db.user.create({ data: { name: "Protected target", email: email(), passwordHash: "fixture-only", twoFactorEnabledAt: new Date() } });
    vi.stubEnv("NODE_ENV", "production");
    const result = await platformAdminService.grantAdmin({ email: user.email, repair: true });
    expect(result.twoFactorEnabled).toBe(true);
    expect(await db.platformPermission.count({ where: { userId: user.id, revokedAt: null } })).toBe(7);
  });

  it("leaves seeded café owner accounts and memberships unchanged when another email is granted", async () => {
    vi.stubEnv("CAFEHUB_SEED_PASSWORD", "CafeHub-test-seed-password-2045");
    await seedDevelopment(db);
    const ownerBefore = await db.user.findMany({ where: { email: { in: ["owner@cafehub.test", "sara@cafehub.test"] } }, orderBy: { email: "asc" }, select: { id: true, email: true, platformRole: true, cafeMemberships: { orderBy: { cafeId: "asc" }, select: { cafeId: true, role: true } }, platformPermissions: { select: { permission: true, revokedAt: true } } } });
    await platformAdminService.grantAdmin({ email: email(), create: true, displayName: "Unrelated admin", password: integrationPassword });
    const ownerAfter = await db.user.findMany({ where: { email: { in: ["owner@cafehub.test", "sara@cafehub.test"] } }, orderBy: { email: "asc" }, select: { id: true, email: true, platformRole: true, cafeMemberships: { orderBy: { cafeId: "asc" }, select: { cafeId: true, role: true } }, platformPermissions: { select: { permission: true, revokedAt: true } } } });
    expect(ownerAfter).toEqual(ownerBefore);
  });
});

describe("admin user, café, moderation, audit, and justified access routes", () => {
  it("requires and records a reason for café decisions, including rejection and suspension", async () => {
    const admin = await createAdmin(["cafes.verify"]);
    const cafe = await createCafe("Review Café", { published: true });
    const missingReason = await verifyCafe(request(`/api/admin/cafes/${cafe.id}/verify`, { action: "verify", reason: "  " }, admin.token), { params: Promise.resolve({ id: cafe.id }) });
    expect(missingReason.status).toBe(400);
    expect(await db.auditLog.findFirst({ where: { targetId: cafe.id, action: "CAFE_ACTION_REJECTED", outcome: "REJECTED" } })).not.toBeNull();
    expect((await verifyCafe(request(`/api/admin/cafes/${cafe.id}/verify`, { action: "verify", reason: "Reviewed the café listing." }, admin.token), { params: Promise.resolve({ id: cafe.id }) })).status).toBe(200);
    expect((await verifyCafe(request(`/api/admin/cafes/${cafe.id}/verify`, { action: "reject", reason: "Evidence did not match the listing." }, admin.token), { params: Promise.resolve({ id: cafe.id }) })).status).toBe(200);
    let updated = await db.cafe.findUniqueOrThrow({ where: { id: cafe.id } });
    expect(updated).toMatchObject({ verified: false, published: false });
    await db.cafe.update({ where: { id: cafe.id }, data: { verified: true, published: true } });
    expect((await verifyCafe(request(`/api/admin/cafes/${cafe.id}/verify`, { action: "suspend", reason: "Temporarily suspend this café." }, admin.token), { params: Promise.resolve({ id: cafe.id }) })).status).toBe(200);
    updated = await db.cafe.findUniqueOrThrow({ where: { id: cafe.id } });
    expect(updated.suspendedAt).toBeInstanceOf(Date);
    expect(await discoverCafes({ q: "Review Café" })).toEqual([]);
    await expect(quoteCart(cafe.id, [{ itemId: "not-an-item", quantity: 1, modifiers: [] }])).rejects.toMatchObject({ code: "CAFE_UNAVAILABLE" });
    expect((await verifyCafe(request(`/api/admin/cafes/${cafe.id}/verify`, { action: "restore", reason: "Suspension review is complete." }, admin.token), { params: Promise.resolve({ id: cafe.id }) })).status).toBe(200);
    expect((await db.cafe.findUniqueOrThrow({ where: { id: cafe.id } })).suspendedAt).toBeNull();
    const logs = await db.auditLog.findMany({ where: { targetId: cafe.id }, orderBy: { createdAt: "asc" } });
    expect(logs.map(log => log.action)).toEqual(["CAFE_ACTION_REJECTED", "CAFE_VERIFIED", "CAFE_REJECTED", "CAFE_SUSPENDED", "CAFE_RESTORED"]);
    expect(logs.slice(1).every(log => log.actorId === admin.user.id && log.reason.length >= 10)).toBe(true);
  });

  it("suspending blocks login and revokes sessions; restoring permits a new login", async () => {
    const admin = await createAdmin(["users.manage"]);
    const user = await db.user.create({ data: { name: "Managed User", email: email(), passwordHash: await hashPassword(integrationPassword), emailVerifiedAt: new Date() } });
    const initialLogin = await login(request("/api/auth/login", { email: user.email, password: integrationPassword, client: "mobile" }));
    const sessionToken = (await initialLogin.json()).token as string;
    expect(initialLogin.status).toBe(200);
    const suspend = await setUserStatus(request(`/api/admin/users/${user.id}/status`, { action: "suspend", reason: "Repeated abuse reports reviewed." }, admin.token, "PATCH"), { params: Promise.resolve({ id: user.id }) });
    expect(suspend.status).toBe(200);
    expect(await currentUser(request("/private", undefined, sessionToken))).toBeNull();
    expect((await login(request("/api/auth/login", { email: user.email, password: integrationPassword, client: "mobile" }))).status).toBe(401);
    const restore = await setUserStatus(request(`/api/admin/users/${user.id}/status`, { action: "restore", reason: "The suspension review is resolved." }, admin.token, "PATCH"), { params: Promise.resolve({ id: user.id }) });
    expect(restore.status).toBe(200);
    expect((await login(request("/api/auth/login", { email: user.email, password: integrationPassword, client: "mobile" }))).status).toBe(200);
    const audits = await db.auditLog.findMany({ where: { targetId: user.id }, orderBy: { createdAt: "asc" } });
    expect(audits.map(row => row.action)).toEqual(["USER_SUSPENDED", "USER_RESTORED"]);
    expect(audits.every(row => row.actorId === admin.user.id && row.reason.length >= 10)).toBe(true);
  });

  it("searches users by name or email and audits the search", async () => {
    const admin = await createAdmin(["users.manage"]);
    const user = await createUser("Searchable Profile", "searchable-profile@test.invalid");
    const response = await searchUsers(request("/api/admin/users?q=Searchable", undefined, admin.token));
    expect((await response.json()).users.map((row: { id: string }) => row.id)).toContain(user.id);
    expect(await db.auditLog.findFirst({ where: { actorId: admin.user.id, action: "USER_SEARCH", targetType: "UserSearch" } })).not.toBeNull();
  });

  it("lists open moderation reports, records a decision, and requires a reason", async () => {
    const admin = await createAdmin(["moderation.review"]);
    const report = await db.moderationReport.create({ data: { reporterId: "reporter-test", targetType: "Cafe", targetId: "cafe-target", description: "This listing appears inaccurate." } });
    expect((await listReports(request("/api/admin/moderation/reports", undefined, admin.token))).status).toBe(200);
    expect((await decideReport(request(`/api/admin/moderation/reports/${report.id}/decision`, { decision: "hide", reason: "The reported content violates policy." }, admin.token), { params: Promise.resolve({ id: report.id }) })).status).toBe(200);
    expect((await db.moderationReport.findUniqueOrThrow({ where: { id: report.id } })).status).toBe("HIDDEN");
    expect(await db.auditLog.findFirst({ where: { actorId: admin.user.id, targetId: report.id, action: "MODERATION_HIDDEN", reason: "The reported content violates policy." } })).not.toBeNull();
    const rejectedReport = await db.moderationReport.create({ data: { targetType: "Cafe", targetId: "another-cafe", description: "Missing reason check." } });
    expect((await decideReport(request(`/api/admin/moderation/reports/${rejectedReport.id}/decision`, { decision: "dismiss", reason: " " }, admin.token), { params: Promise.resolve({ id: rejectedReport.id }) })).status).toBe(400);
    expect(await db.auditLog.findFirst({ where: { actorId: admin.user.id, targetId: rejectedReport.id, outcome: "REJECTED" } })).not.toBeNull();
  });

  it("lets a user create a report that a moderator lists and actions with a reason", async () => {
    const reporter = await createUser("Report creator");
    const reporterToken = await createSessionToken(reporter.id);
    const cafe = await createCafe("Reported Café");
    const submitted = await createReport(request("/api/reports", { targetType: "Cafe", targetId: cafe.id, description: "The address shown for this café is incorrect." }, reporterToken));
    expect(submitted.status).toBe(201);
    const report = (await submitted.json()).report as { id: string; status: string };
    expect(report.status).toBe("OPEN");
    const moderator = await createAdmin(["moderation.review"]);
    const listed = await listReports(request("/api/admin/moderation/reports", undefined, moderator.token));
    expect((await listed.json()).reports).toContainEqual(expect.objectContaining({ id: report.id, targetId: cafe.id }));
    const action = await decideReport(request(`/api/admin/moderation/reports/${report.id}/decision`, { decision: "hide", reason: "The café address does not match the evidence." }, moderator.token), { params: Promise.resolve({ id: report.id }) });
    expect(action.status).toBe(200);
    expect(await db.moderationReport.findUniqueOrThrow({ where: { id: report.id } })).toMatchObject({ status: "HIDDEN", reviewedById: moderator.user.id, decisionReason: "The café address does not match the evidence." });
  });

  it("filters audit records by actor, action, target, and date range", async () => {
    const admin = await createAdmin(["audit.view"]);
    await db.auditLog.create({ data: { actorId: "audit-filter-actor", action: "CAFE_TEST_ACTION", targetType: "Cafe", targetId: "target-77", reason: "Reviewed for filter test.", details: {} } });
    const from = new Date(Date.now() - 60_000).toISOString();
    const to = new Date(Date.now() + 60_000).toISOString();
    const params = new URLSearchParams({ actor: "audit-filter-actor", action: "CAFE_TEST", target: "target-77", from, to });
    const response = await listAudit(request(`/api/admin/audit?${params}`, undefined, admin.token));
    expect(response.status).toBe(200);
    expect((await response.json()).logs).toMatchObject([expect.objectContaining({ action: "CAFE_TEST_ACTION", targetId: "target-77" })]);
  });

  it("audits rejected and justified order views with the written reason", async () => {
    const admin = await createAdmin(["orders.view_justified"]);
    const customer = await createUser("Private Order Customer");
    const cafe = await createCafe("Private Order Café");
    const order = await db.order.create({ data: { cafeId: cafe.id, customerId: customer.id, idempotencyKey: randomUUID(), subtotalMinor: 1200, totalMinor: 1200 } });
    expect((await viewOrder(request(`/api/admin/orders/${order.id}/view`, {}, admin.token), { params: Promise.resolve({ id: order.id }) })).status).toBe(400);
    const viewed = await viewOrder(request(`/api/admin/orders/${order.id}/view`, { reason: "Customer requested support review." }, admin.token), { params: Promise.resolve({ id: order.id }) });
    expect(viewed.status).toBe(200);
    expect((await viewed.json()).order).toMatchObject({ id: order.id, customer: { email: customer.email } });
    const logs = await db.auditLog.findMany({ where: { targetId: order.id }, orderBy: { createdAt: "asc" } });
    expect(logs.map(log => log.outcome)).toEqual(["REJECTED", "SUCCEEDED"]);
    expect(logs[1]).toMatchObject({ actorId: admin.user.id, reason: "Customer requested support review." });
  });

  it("keeps message access behind its permission and audit reason while returning 501", async () => {
    const admin = await createAdmin(["messages.view_justified"]);
    expect((await viewMessage(request("/api/admin/messages/message-1/view", {}, admin.token), { params: Promise.resolve({ id: "message-1" }) })).status).toBe(400);
    const messageResponse = await viewMessage(request("/api/admin/messages/message-1/view", { reason: "Support case needs a message review." }, admin.token), { params: Promise.resolve({ id: "message-1" }) });
    expect(messageResponse.status).toBe(501);
    expect(await messageResponse.text()).toBe("");
    const logs = await db.auditLog.findMany({ where: { targetId: "message-1" }, orderBy: { createdAt: "asc" } });
    expect(logs.map(log => log.outcome)).toEqual(["REJECTED", "REJECTED"]);
    expect(logs[1].reason).toBe("Support case needs a message review.");
  });
});
