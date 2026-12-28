import type { Prisma, Role } from "@prisma/client";
import { currentUser } from "@/lib/auth";
import { identityRepository } from "@/lib/identity/repository";
import { platformAdminRepository } from "@/lib/platform-admin/repository";
import { platformPermissionCodes, type PlatformPermission } from "@/lib/platform-admin/permissions";
import { accountApprovalService } from "@/lib/account-approval/service";

export type AuthorizationAction =
  | "cafe.manage"
  | "cafe.staff.read"
  | "cafe.staff.manage"
  | "cafe.orders.read"
  | "cafe.order.prepare"
  | "cafe.order.settle"
  | "cafe.order.handoff"
  | "cafe.order.reject"
  | "cafe.receipts.read";

const cafeRoles: Partial<Record<AuthorizationAction, Role[]>> = {
  "cafe.manage": ["OWNER"],
  "cafe.staff.read": ["OWNER", "MANAGER"],
  "cafe.staff.manage": ["OWNER"],
  "cafe.orders.read": ["OWNER", "KITCHEN", "MANAGER"],
  "cafe.order.prepare": ["OWNER", "KITCHEN", "MANAGER"],
  "cafe.order.settle": ["OWNER"],
  "cafe.order.handoff": ["OWNER"],
  "cafe.order.reject": ["OWNER", "MANAGER"],
  "cafe.receipts.read": ["OWNER", "MANAGER"],
};

export class AuthorizationError extends Error {
  constructor(public readonly status: 401 | 403 | 404, public readonly code: string) { super(code); }
}

export async function requireApprovedUser(request?: Request) {
  const actor = await currentUser(request);
  if (!actor) throw new AuthorizationError(401, "SIGN_IN_REQUIRED");
  if (actor.approvalStatus === "PENDING") throw new AuthorizationError(403, "APPROVAL_PENDING");
  if (actor.approvalStatus === "REJECTED") throw new AuthorizationError(403, "APPROVAL_REJECTED");
  return actor;
}

export async function requireRequestedRole(request: Request | undefined, requestedRole: "CUSTOMER" | "CAFE_OWNER") {
  const actor = await requireApprovedUser(request);
  const application = await accountApprovalService.requestedRole(actor.id);
  if (!application || application.status !== "APPROVED" || application.requestedRole !== requestedRole) {
    throw new AuthorizationError(403, "REQUESTED_ROLE_REQUIRED");
  }
  return actor;
}

export async function authorizationGuard(request: Request | undefined, action: AuthorizationAction, cafeId?: string, resourceOwnerId?: string) {
  const actor = await requireApprovedUser(request);
  if (resourceOwnerId === actor.id && action === "cafe.orders.read") return { actor, memberships: [] };

  const allowedRoles = cafeRoles[action] ?? [];
  const memberships = await identityRepository.findCafeMemberships(actor.id, cafeId, allowedRoles);
  if (!memberships.length) {
    const anyMembership = cafeId ? await identityRepository.findCafeMembership(actor.id, cafeId) : null;
    if (cafeId && !anyMembership) throw new AuthorizationError(404, "RESOURCE_NOT_FOUND");
    if (cafeId || await identityRepository.findAnyCafeMembership(actor.id)) throw new AuthorizationError(403, "CAFE_ROLE_REQUIRED");
    throw new AuthorizationError(404, "RESOURCE_NOT_FOUND");
  }
  return { actor, memberships };
}

export async function requirePlatformPermission(request: Request | undefined, permission: PlatformPermission) {
  const actor = await requireApprovedUser(request);
  if (actor.platformRole !== "ADMIN" || !await platformAdminRepository.hasPermission(actor.id, platformPermissionCodes[permission])) {
    throw new AuthorizationError(403, "PLATFORM_PERMISSION_REQUIRED");
  }
  return { actor, permission };
}

export async function requireMembership(actorId: string, cafeId: string, roles: Role[]) {
  const membership = await identityRepository.findCafeMemberships(actorId, cafeId, roles).then(rows => rows[0] ?? null);
  if (!membership) throw new Error("FORBIDDEN");
  return membership;
}

export async function canReadOrder(actorId: string, order: { id: string; customerId: string; cafeId: string }) {
  if (order.customerId === actorId) return true;
  return Boolean(await identityRepository.hasOrderReadMembership(actorId, order.cafeId));
}

export async function lockMembership(tx: Prisma.TransactionClient, actorId: string, cafeId: string, roles: Role[]) {
  const rows = await identityRepository.lockCafeMembership(tx, actorId, cafeId, roles);
  if (!rows.length) throw new Error("FORBIDDEN");
}
