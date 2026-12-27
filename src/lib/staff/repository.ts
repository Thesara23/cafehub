import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export type StaffRole = "KITCHEN" | "WAITER" | "MANAGER";
const staffRoles: StaffRole[] = ["KITCHEN", "WAITER", "MANAGER"];
const memberSelect = {
  id: true,
  userId: true,
  cafeId: true,
  role: true,
  joinedAt: true,
  user: { select: { id: true, name: true, email: true, approvalStatus: true } },
} as const;

export const staffRepository = {
  list(cafeId: string) {
    return prisma.cafeMembership.findMany({
      where: { cafeId, role: { in: ["OWNER", ...staffRoles] } },
      select: memberSelect,
      orderBy: [{ role: "asc" }, { joinedAt: "asc" }, { id: "asc" }],
    });
  },
  incrementAddRateLimit(ownerId: string, windowStart: Date) {
    const key = createHash("sha256").update(`staff-add:${ownerId}`).digest("hex");
    return prisma.authRateLimit.upsert({
      where: { key_windowStart: { key, windowStart } },
      create: { key, windowStart, count: 1 },
      update: { count: { increment: 1 } },
      select: { count: true },
    });
  },
  async add(cafeId: string, actorId: string, email: string, role: StaffRole) {
    try {
      return await prisma.$transaction(async tx => {
        const user = await tx.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } }, select: { id: true, email: true, name: true, approvalStatus: true } });
        if (!user) return { error: "USER_NOT_FOUND" as const };
        if (user.approvalStatus !== "APPROVED") return { error: "USER_NOT_APPROVED" as const };
        const current = await tx.cafeMembership.findMany({ where: { cafeId, userId: user.id }, select: { id: true, role: true } });
        if (current.some(membership => membership.role === "OWNER")) return { error: "OWNER_ROLE_PROTECTED" as const };
        if (current.some(membership => staffRoles.includes(membership.role as StaffRole))) return { error: "STAFF_ALREADY_EXISTS" as const };
        const membership = await tx.cafeMembership.create({ data: { cafeId, userId: user.id, role }, select: memberSelect });
        await tx.auditLog.create({ data: {
          actorId,
          action: "CAFE_STAFF_ADDED",
          targetType: "CafeMembership",
          targetId: membership.id,
          details: { cafeId, targetUserId: user.id, oldRole: null, newRole: role },
        } });
        return { membership };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { error: "STAFF_ALREADY_EXISTS" as const };
      throw error;
    }
  },
  async change(cafeId: string, membershipId: string, actorId: string, role: StaffRole) {
    return prisma.$transaction(async tx => {
      const current = await tx.cafeMembership.findFirst({ where: { id: membershipId, cafeId }, select: memberSelect });
      if (!current) return { error: "STAFF_NOT_FOUND" as const };
      if (current.role === "OWNER") {
        const owners = await tx.cafeMembership.count({ where: { cafeId, role: "OWNER" } });
        return { error: owners <= 1 ? "LAST_OWNER_PROTECTED" as const : "OWNER_ROLE_PROTECTED" as const };
      }
      if (!staffRoles.includes(current.role as StaffRole)) return { error: "STAFF_NOT_FOUND" as const };
      if (current.role === role) return { membership: current, unchanged: true as const };
      const duplicate = await tx.cafeMembership.findFirst({ where: { cafeId, userId: current.userId, role }, select: { id: true } });
      if (duplicate) return { error: "STAFF_ALREADY_EXISTS" as const };
      const membership = await tx.cafeMembership.update({ where: { id: membershipId }, data: { role }, select: memberSelect });
      await tx.auditLog.create({ data: {
        actorId,
        action: "CAFE_STAFF_ROLE_CHANGED",
        targetType: "CafeMembership",
        targetId: membership.id,
        details: { cafeId, targetUserId: membership.userId, oldRole: current.role, newRole: role },
      } });
      return { membership };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  },
  async remove(cafeId: string, membershipId: string, actorId: string) {
    return prisma.$transaction(async tx => {
      const current = await tx.cafeMembership.findFirst({ where: { id: membershipId, cafeId }, select: memberSelect });
      if (!current) return { error: "STAFF_NOT_FOUND" as const };
      if (current.role === "OWNER") {
        const owners = await tx.cafeMembership.count({ where: { cafeId, role: "OWNER" } });
        return { error: owners <= 1 ? "LAST_OWNER_PROTECTED" as const : "OWNER_ROLE_PROTECTED" as const };
      }
      if (!staffRoles.includes(current.role as StaffRole)) return { error: "STAFF_NOT_FOUND" as const };
      await tx.cafeMembership.delete({ where: { id: membershipId } });
      await tx.auditLog.create({ data: {
        actorId,
        action: "CAFE_STAFF_REMOVED",
        targetType: "CafeMembership",
        targetId: membershipId,
        details: { cafeId, targetUserId: current.userId, oldRole: current.role, newRole: null },
      } });
      return { removed: true as const };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  },
};
