import { prisma } from "@/lib/prisma";

export const accountApprovalRepository = {
  status(userId: string) {
    return prisma.user.findUnique({
      where: { id: userId },
      select: {
        approvalStatus: true,
        accountApplication: { select: { requestedRole: true, status: true, decisionReason: true, decidedAt: true } },
      },
    });
  },

  hasApprovedRole(userId: string, requestedRole: "CUSTOMER" | "CAFE_OWNER") {
    return prisma.accountApplication.findFirst({ where: { userId, requestedRole, status: "APPROVED" }, select: { id: true } });
  },

  requestedRole(userId: string) {
    return prisma.accountApplication.findUnique({ where: { userId }, select: { requestedRole: true, status: true } });
  },

  listPending() {
    return prisma.accountApplication.findMany({
      where: { status: "PENDING" },
      select: { id: true, requestedRole: true, createdAt: true, user: { select: { id: true, name: true, email: true } } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: 100,
    });
  },

  async decide(actorId: string, applicationId: string, decision: "APPROVED" | "REJECTED", reason?: string) {
    return prisma.$transaction(async tx => {
      const current = await tx.accountApplication.findUnique({
        where: { id: applicationId },
        select: { id: true, userId: true, requestedRole: true, status: true, user: { select: { id: true, name: true, email: true } } },
      });
      if (!current) return null;
      if (current.status !== "PENDING") throw new Error("APPLICATION_ALREADY_DECIDED");
      const now = new Date();
      const changed = await tx.accountApplication.updateMany({
        where: { id: applicationId, status: "PENDING" },
        data: { status: decision, decidedById: actorId, decidedAt: now, decisionReason: reason ?? null },
      });
      if (changed.count !== 1) throw new Error("APPLICATION_ALREADY_DECIDED");
      await tx.user.update({ where: { id: current.userId }, data: { approvalStatus: decision } });
      await tx.auditLog.create({
        data: {
          actorId,
          action: `ACCOUNT_APPLICATION_${decision}`,
          targetType: "AccountApplication",
          targetId: applicationId,
          reason: reason ?? "",
          outcome: "SUCCEEDED",
          details: { userId: current.userId, requestedRole: current.requestedRole },
        },
      });
      return { user: current.user, requestedRole: current.requestedRole, decision, reason };
    }, { isolationLevel: "Serializable" });
  },
};
