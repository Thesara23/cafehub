import { prisma } from "@/lib/prisma";

export type ReportTargetType = "Cafe" | "MenuItem" | "User";

export class ModerationReportError extends Error {
  constructor(public readonly code: "TARGET_NOT_FOUND") { super(code); }
}

export const moderationService = {
  async createReport(reporterId: string, input: { targetType: ReportTargetType; targetId: string; description: string }) {
    const description = input.description.trim();
    const exists = input.targetType === "Cafe"
      ? await prisma.cafe.findUnique({ where: { id: input.targetId }, select: { id: true } })
      : input.targetType === "MenuItem"
        ? await prisma.menuItem.findUnique({ where: { id: input.targetId }, select: { id: true } })
        : await prisma.user.findUnique({ where: { id: input.targetId }, select: { id: true } });
    if (!exists) throw new ModerationReportError("TARGET_NOT_FOUND");
    return prisma.moderationReport.create({
      data: { reporterId, targetType: input.targetType, targetId: input.targetId, description },
      select: { id: true, targetType: true, targetId: true, description: true, status: true, createdAt: true },
    });
  },
};
