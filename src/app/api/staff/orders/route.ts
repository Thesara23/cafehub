import { NextResponse } from "next/server";
import { authorizationGuard, AuthorizationError } from "@/lib/access";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  try {
    const { memberships } = await authorizationGuard(request, "cafe.orders.read");
    const orders = await prisma.order.findMany({
      where: { cafeId: { in: memberships.map(membership => membership.cafeId) }, status: { in: ["PENDING", "ACCEPTED", "PREPARING", "READY", "COMPLETED"] } },
      include: { cafe: { select: { name: true } }, lines: true },
      orderBy: { createdAt: "asc" },
      take: 100,
    });
    const rolesByCafe = new Map(memberships.map(membership => [membership.cafeId, membership.role]));
    return NextResponse.json(orders.map(order => {
      const ownerOrManager = ["OWNER", "MANAGER"].includes(rolesByCafe.get(order.cafeId) ?? "");
      return { ...order, canReject: ownerOrManager, canViewReceipt: ownerOrManager };
    }));
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.code === "APPROVAL_PENDING" || error.code === "APPROVAL_REJECTED" ? error.code : "Staff access required.", code: error.code }, { status: error.status });
    throw error;
  }
}
