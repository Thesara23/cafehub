import { hashPassword, isStrongPassword } from "@/lib/identity/crypto";
import { allPlatformPermissions, platformPermissionCodes, type PlatformPermission } from "./permissions";
import { platformAdminRepository } from "./repository";

export class PlatformAdminError extends Error {
  constructor(public readonly code: "INVALID_INPUT" | "USER_NOT_FOUND" | "WEAK_PASSWORD" | "PRODUCTION_2FA_REQUIRED" | "REASON_REQUIRED" | "REPORT_ALREADY_DECIDED") { super(code); }
}

function normalizedReason(value: string) {
  const reason = value.trim();
  if (reason.length < 10 || reason.length > 1000) throw new PlatformAdminError("REASON_REQUIRED");
  return reason;
}

export const platformAdminService = {
  findGrantTarget(emailInput: string) {
    return platformAdminRepository.findUserForGrant(emailInput.trim().toLowerCase());
  },

  async requirePermission(userId: string, permission: PlatformPermission) {
    return platformAdminRepository.hasPermission(userId, platformPermissionCodes[permission]);
  },

  async grantAdmin(input: { email: string; create?: boolean; repair?: boolean; displayName?: string; password?: string }) {
    const email = input.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new PlatformAdminError("INVALID_INPUT");
    const existing = await platformAdminRepository.findUserForGrant(email);
    if (!existing && !input.create) throw new PlatformAdminError("USER_NOT_FOUND");
    if (process.env.NODE_ENV === "production" && !existing?.twoFactorEnabledAt) throw new PlatformAdminError("PRODUCTION_2FA_REQUIRED");

    if (existing && !input.repair) {
      return platformAdminRepository.grantAdmin({ email, permissions: allPlatformPermissions.map(permission => platformPermissionCodes[permission]) });
    }

    let displayName: string | undefined;
    let passwordHash: string | undefined;
    if (!existing) {
      displayName = input.displayName?.trim();
      if (!displayName || displayName.length > 100 || !input.password) throw new PlatformAdminError("INVALID_INPUT");
      if (!isStrongPassword(input.password)) throw new PlatformAdminError("WEAK_PASSWORD");
      passwordHash = await hashPassword(input.password);
    }
    return platformAdminRepository.grantAdmin({ email, displayName, passwordHash, repair: input.repair, permissions: allPlatformPermissions.map(permission => platformPermissionCodes[permission]) });
  },

  async searchUsers(actorId: string, queryInput: string) {
    const query = queryInput.trim().slice(0, 100);
    if (query.length < 2) throw new PlatformAdminError("INVALID_INPUT");
    return platformAdminRepository.searchUsers(actorId, query);
  },

  async setUserSuspension(actorId: string, userId: string, action: "suspend" | "restore", reasonInput: string) {
    return platformAdminRepository.setUserSuspension(actorId, userId, action, normalizedReason(reasonInput));
  },

  async setCafeStatus(actorId: string, cafeId: string, action: "verify" | "reject" | "suspend" | "restore", reasonInput: string) {
    return platformAdminRepository.setCafeStatus(actorId, cafeId, action, normalizedReason(reasonInput));
  },

  listOpenReports(actorId: string) {
    return platformAdminRepository.listOpenReports(actorId);
  },

  async decideReport(actorId: string, reportId: string, decision: string, reasonInput: string) {
    const status = platformAdminRepository.nextReportStatus(decision);
    if (!status) throw new PlatformAdminError("INVALID_INPUT");
    return platformAdminRepository.decideReport(actorId, reportId, status, normalizedReason(reasonInput));
  },

  listAuditLogs(filters: { actorId?: string; action?: string; target?: string; from?: Date; to?: Date; offset: number; limit: number }) {
    return platformAdminRepository.listAuditLogs(filters);
  },

  async rejectSensitiveView(actorId: string, action: string, targetType: string, targetId: string) {
    return platformAdminRepository.recordSensitiveView(actorId, `${action}_REJECTED`, targetType, targetId, "", "REJECTED", { reasonCode: "REASON_REQUIRED" });
  },

  async recordRejectedAction(actorId: string, action: string, targetType: string, targetId: string, reasonInput: unknown) {
    const reason = typeof reasonInput === "string" ? reasonInput.trim().slice(0, 1000) : "";
    return platformAdminRepository.recordSensitiveView(actorId, `${action}_REJECTED`, targetType, targetId, reason, "REJECTED", { reasonCode: "INVALID_INPUT" });
  },

  async viewOrder(actorId: string, orderId: string, reasonInput: string) {
    return platformAdminRepository.viewOrder(actorId, orderId, normalizedReason(reasonInput));
  },

  async recordMessagePlaceholder(actorId: string, messageId: string, reasonInput: string) {
    const reason = normalizedReason(reasonInput);
    await platformAdminRepository.recordSensitiveView(actorId, "MESSAGE_VIEW_UNAVAILABLE", "Message", messageId, reason, "REJECTED", { reasonCode: "FEATURE_NOT_IMPLEMENTED" });
  },
};
