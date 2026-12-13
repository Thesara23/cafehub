import { prisma } from "@/lib/prisma";
import type { Role } from "@prisma/client";

export async function requireMembership(actorId: string, cafeId: string, roles: Role[]) {
  const membership = await prisma.membership.findFirst({ where: { userId: actorId, cafeId, role: { in: roles } } });
  if (!membership) throw new Error("FORBIDDEN");
  return membership;
}
export async function canReadOrder(actorId: string, order: { id: string; customerId: string; cafeId: string }) {
  if (order.customerId === actorId) return true;
  return Boolean(await prisma.membership.findFirst({ where: { userId: actorId, cafeId: order.cafeId, role: { in: ["OWNER", "KITCHEN"] } } }));
}
