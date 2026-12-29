import { NextResponse } from "next/server";
import { authorizationGuard, AuthorizationError } from "@/lib/access";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  try {
    const { memberships } = await authorizationGuard(request, "cafe.orders.read");
    const orders = await prisma.order.findMany({
      where: { OR: [
        { cafeId: { in: memberships.map(member => member.cafeId) }, status: { in: ["PENDING", "ACCEPTED", "PREPARING", "READY"] } },
        { cafeId: { in: memberships.filter(member => member.role === "OWNER" || member.role === "MANAGER").map(member => member.cafeId) }, status: "COMPLETED" },
      ] },
      select: {
        id: true, cafeId: true, status: true, paymentStatus: true, totalMinor: true, currency: true, createdAt: true, note: true,
        cafe: { select: { name: true } },
        lines: { select: { menuItemId: true, itemName: true, quantity: true, modifiers: true } },
      },
      orderBy: { createdAt: "asc" },
      take: 100,
    });
    return NextResponse.json(orders.map(({ paymentStatus, totalMinor, currency, ...order }) => {
      const roles = memberships.filter(member => member.cafeId === order.cafeId).map(member => member.role);
      const owner = roles.includes("OWNER");
      return {
        ...order,
        paymentStatus: owner ? paymentStatus : null,
        totalMinor: owner ? totalMinor : null,
        currency: owner ? currency : null,
        canPrepare: owner || roles.includes("KITCHEN"),
        canSettle: owner,
        canReject: owner,
        canViewReceipt: owner || roles.includes("MANAGER"),
      };
    }));
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.code === "APPROVAL_PENDING" || error.code === "APPROVAL_REJECTED" ? error.code : "Staff access required.", code: error.code }, { status: error.status });
    throw error;
  }
}
