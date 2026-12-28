import { Prisma, type AuditOutcome, type ModerationReportStatus, type PlatformPermissionCode } from "@prisma/client";
import { prisma } from "@/lib/prisma";

const systemGrantActor = "system:grant-admin";

export const platformAdminRepository = {
  hasPermission(userId: string, permission: PlatformPermissionCode) {
    return prisma.platformPermission.findFirst({ where: { userId, permission, revokedAt: null }, select: { id: true } });
  },

  findUserForGrant(email: string) {
    return prisma.user.findUnique({ where: { email }, select: { id: true, email: true, platformRole: true, approvalStatus: true, twoFactorEnabledAt: true, platformPermissions: { where: { revokedAt: null }, select: { id: true } } } });
  },

  async grantAdmin(input: { email: string; displayName?: string; passwordHash?: string; repair?: boolean; permissions: PlatformPermissionCode[] }) {
    return prisma.$transaction(async tx => {
      let user = await tx.user.findUnique({ where: { email: input.email }, select: { id: true, email: true, platformRole: true, approvalStatus: true, twoFactorEnabledAt: true } });
      let created = false;
      if (!user) {
        if (!input.displayName || !input.passwordHash) throw new Error("CREATE_DETAILS_REQUIRED");
        user = await tx.user.create({ data: { name: input.displayName, email: input.email, passwordHash: input.passwordHash, emailVerifiedAt: new Date(), platformRole: "ADMIN", approvalStatus: "APPROVED" }, select: { id: true, email: true, platformRole: true, approvalStatus: true, twoFactorEnabledAt: true } });
        created = true;
      }

      if (!created && !input.repair) {
        const activePermissionCount = await tx.platformPermission.count({ where: { userId: user.id, revokedAt: null } });
        return { userId: user.id, email: user.email, platformRole: user.platformRole, approvalStatus: user.approvalStatus, activePermissionCount, created, twoFactorEnabled: Boolean(user.twoFactorEnabledAt), changed: false };
      }

      const needsRole = user.platformRole !== "ADMIN";
      const needsApproval = user.approvalStatus !== "APPROVED";
      if (needsRole || needsApproval) await tx.user.update({ where: { id: user.id }, data: { platformRole: "ADMIN", approvalStatus: "APPROVED" } });

      const existing = await tx.platformPermission.findMany({ where: { userId: user.id }, select: { permission: true, revokedAt: true } });
      const existingByPermission = new Map(existing.map(row => [row.permission, row.revokedAt]));
      let permissionChanged = false;
      for (const permission of input.permissions) {
        const revokedAt = existingByPermission.get(permission);
        if (!existingByPermission.has(permission)) {
          await tx.platformPermission.create({ data: { userId: user.id, permission, grantedById: systemGrantActor } });
          permissionChanged = true;
        } else if (revokedAt) {
          await tx.platformPermission.update({ where: { userId_permission: { userId: user.id, permission } }, data: { grantedById: systemGrantActor, grantedAt: new Date(), revokedAt: null } });
          permissionChanged = true;
        }
      }

      if (needsRole || needsApproval || permissionChanged || created) {
        const permissionNames: Record<PlatformPermissionCode, string> = {
          USERS_MANAGE: "users.manage",
          CAFES_VERIFY: "cafes.verify",
          MODERATION_REVIEW: "moderation.review",
          AUDIT_VIEW: "audit.view",
          SETTINGS_MANAGE: "settings.manage",
          ORDERS_VIEW_JUSTIFIED: "orders.view_justified",
          MESSAGES_VIEW_JUSTIFIED: "messages.view_justified",
          APPLICATIONS_REVIEW: "applications.review",
          ORDERS_OVERRIDE: "orders.override",
        };
        await tx.auditLog.create({ data: {
          actorId: systemGrantActor, action: "PLATFORM_ADMIN_GRANTED", targetType: "User", targetId: user.id,
          reason: "Platform administrator grant", details: { permissions: input.permissions.map(permission => permissionNames[permission]), created },
        } });
      }
      const activePermissionCount = await tx.platformPermission.count({ where: { userId: user.id, revokedAt: null } });
      return { userId: user.id, email: user.email, platformRole: "ADMIN" as const, approvalStatus: "APPROVED" as const, activePermissionCount, created, twoFactorEnabled: Boolean(user.twoFactorEnabledAt), changed: needsRole || needsApproval || permissionChanged || created };
    }, { isolationLevel: "Serializable" });
  },

  searchUsers(actorId: string, query: string) {
    return prisma.$transaction(async tx => {
      const users = await tx.user.findMany({
        where: { OR: [{ email: { contains: query, mode: "insensitive" } }, { name: { contains: query, mode: "insensitive" } }] },
        select: { id: true, name: true, email: true, platformRole: true, suspendedAt: true, suspensionReason: true, createdAt: true },
        orderBy: [{ name: "asc" }, { email: "asc" }], take: 50,
      });
      await tx.auditLog.create({ data: { actorId, action: "USER_SEARCH", targetType: "UserSearch", targetId: "*", reason: "User search", details: { query, results: users.length } } });
      return users;
    });
  },

  async setUserSuspension(actorId: string, userId: string, action: "suspend" | "restore", reason: string) {
    return prisma.$transaction(async tx => {
      const before = await tx.user.findUnique({ where: { id: userId }, select: { id: true, name: true, email: true, platformRole: true, suspendedAt: true } });
      if (!before) return null;
      const now = new Date();
      const after = await tx.user.update({ where: { id: userId }, data: {
        suspendedAt: action === "suspend" ? now : null,
        suspensionReason: action === "suspend" ? reason : null,
        sessionVersion: { increment: 1 },
      }, select: { id: true, name: true, email: true, platformRole: true, suspendedAt: true } });
      if (action === "suspend") await tx.authSession.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } });
      await tx.auditLog.create({ data: {
        actorId, action: action === "suspend" ? "USER_SUSPENDED" : "USER_RESTORED", targetType: "User", targetId: userId, reason,
        details: { beforeSuspended: Boolean(before.suspendedAt), afterSuspended: Boolean(after.suspendedAt) },
      } });
      return after;
    }, { isolationLevel: "Serializable" });
  },

  async setCafeStatus(actorId: string, cafeId: string, action: "verify" | "reject" | "suspend" | "restore", reason: string) {
    return prisma.$transaction(async tx => {
      const before = await tx.cafe.findUnique({ where: { id: cafeId }, select: { id: true, slug: true, name: true, verified: true, published: true, suspendedAt: true } });
      if (!before) return null;
      const after = await tx.cafe.update({ where: { id: cafeId }, data: action === "verify" ? { verified: true } : action === "reject" ? { verified: false, published: false } : action === "suspend" ? { suspendedAt: new Date(), suspensionReason: reason } : { suspendedAt: null, suspensionReason: null }, select: { id: true, slug: true, name: true, verified: true, published: true, suspendedAt: true } });
      const auditAction = ({ verify: "CAFE_VERIFIED", reject: "CAFE_REJECTED", suspend: "CAFE_SUSPENDED", restore: "CAFE_RESTORED" } as const)[action];
      await tx.auditLog.create({ data: {
        actorId, action: auditAction, targetType: "Cafe", targetId: cafeId, reason,
        details: { before: { verified: before.verified, published: before.published, suspended: Boolean(before.suspendedAt) }, after: { verified: after.verified, published: after.published, suspended: Boolean(after.suspendedAt) } },
      } });
      await tx.cafeAuditLog.create({ data: { actorId, cafeId, action: auditAction, resourceType: "Cafe", resourceId: cafeId, details: { reason, before, after } } });
      return after;
    }, { isolationLevel: "Serializable" });
  },

  listOpenReports(actorId: string) {
    return prisma.$transaction(async tx => {
      const reports = await tx.moderationReport.findMany({ where: { status: "OPEN" }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: 100, select: { id: true, reporterId: true, targetType: true, targetId: true, description: true, status: true, createdAt: true } });
      await tx.auditLog.create({ data: { actorId, action: "MODERATION_QUEUE_VIEWED", targetType: "ModerationQueue", targetId: "open", reason: "Moderation queue review", details: { reports: reports.length } } });
      return reports;
    });
  },

  async decideReport(actorId: string, reportId: string, decision: Exclude<ModerationReportStatus, "OPEN">, reason: string) {
    return prisma.$transaction(async tx => {
      const before = await tx.moderationReport.findUnique({ where: { id: reportId }, select: { id: true, status: true, targetType: true, targetId: true } });
      if (!before) return null;
      if (before.status !== "OPEN") throw new Error("REPORT_ALREADY_DECIDED");
      const report = await tx.moderationReport.update({ where: { id: reportId }, data: { status: decision, reviewedById: actorId, reviewedAt: new Date(), decisionReason: reason }, select: { id: true, targetType: true, targetId: true, status: true, reviewedById: true, reviewedAt: true, decisionReason: true } });
      await tx.auditLog.create({ data: { actorId, action: `MODERATION_${decision}`, targetType: "ModerationReport", targetId: reportId, reason, details: { reportTargetType: report.targetType, reportTargetId: report.targetId } } });
      return report;
    }, { isolationLevel: "Serializable" });
  },

  listAuditLogs(filters: { actorId?: string; action?: string; target?: string; from?: Date; to?: Date; offset: number; limit: number }) {
    return prisma.auditLog.findMany({
      where: {
        ...(filters.actorId ? { actorId: filters.actorId } : {}),
        ...(filters.action ? { action: { contains: filters.action, mode: "insensitive" as const } } : {}),
        ...(filters.target ? { OR: [{ targetId: { contains: filters.target, mode: "insensitive" as const } }, { targetType: { contains: filters.target, mode: "insensitive" as const } }] } : {}),
        ...((filters.from || filters.to) ? { createdAt: { ...(filters.from ? { gte: filters.from } : {}), ...(filters.to ? { lte: filters.to } : {}) } } : {}),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: filters.offset, take: filters.limit,
    });
  },

  recordSensitiveView(actorId: string, action: string, targetType: string, targetId: string, reason: string, outcome: AuditOutcome, details: Record<string, unknown> = {}) {
    return prisma.auditLog.create({ data: { actorId, action, targetType, targetId, reason, outcome, details: details as Prisma.InputJsonValue } });
  },

  async viewOrder(actorId: string, orderId: string, reason: string) {
    return prisma.$transaction(async tx => {
      const order = await tx.order.findUnique({ where: { id: orderId }, select: {
        id: true, status: true, paymentStatus: true, paymentMethod: true, currency: true, subtotalMinor: true, totalMinor: true, note: true, createdAt: true,
        customer: { select: { id: true, name: true, email: true } }, cafe: { select: { id: true, name: true, slug: true } },
        lines: { select: { itemName: true, quantity: true, unitPriceMinor: true, lineTotalMinor: true, currency: true, modifiers: true } },
      } });
      await tx.auditLog.create({ data: { actorId, action: order ? "ORDER_VIEWED" : "ORDER_VIEW_NOT_FOUND", targetType: "Order", targetId: orderId, reason, outcome: order ? "SUCCEEDED" : "REJECTED", details: {} } });
      return order;
    });
  },

  nextReportStatus(decision: string): Exclude<ModerationReportStatus, "OPEN"> | null {
    if (decision === "dismiss") return "DISMISSED";
    if (decision === "hide") return "HIDDEN";
    if (decision === "remove") return "REMOVED";
    return null;
  },

  permissionCode(permission: string) {
    return permission as PlatformPermissionCode;
  },
};
