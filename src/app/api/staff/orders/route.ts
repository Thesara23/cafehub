import { NextResponse } from "next/server";
import { authorizationGuard, AuthorizationError } from "@/lib/access";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  try {
    const { memberships } = await authorizationGuard(request, "cafe.orders.read");
    const rolesByCafe = new Map<string, Set<string>>();
    for (const { cafeId, role } of memberships) {
      const roles = rolesByCafe.get(cafeId);
      if (roles) roles.add(role);
      else rolesByCafe.set(cafeId, new Set([role]));
    }
    const completedCafeIds = Array.from(rolesByCafe)
      .filter(([, roles]) => roles.has("OWNER") || roles.has("MANAGER"))
      .map(([cafeId]) => cafeId);
    const orders = await prisma.order.findMany({
      where: { OR: [
        { cafeId: { in: Array.from(rolesByCafe.keys()) }, status: { in: ["PENDING", "ACCEPTED", "PREPARING", "READY"] } },
        { cafeId: { in: completedCafeIds }, status: "COMPLETED" },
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
      const roles = rolesByCafe.get(order.cafeId);
      const owner = roles?.has("OWNER") ?? false;
      return {
        ...order,
        paymentStatus: owner ? paymentStatus : null,
        totalMinor: owner ? totalMinor : null,
        currency: owner ? currency : null,
        canPrepare: owner || (roles?.has("KITCHEN") ?? false),
        canSettle: owner,
        canReject: owner,
        canViewReceipt: owner || (roles?.has("MANAGER") ?? false),
      };
    }));
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.code === "APPROVAL_PENDING" || error.code === "APPROVAL_REJECTED" ? error.code : "Staff access required.", code: error.code }, { status: error.status });
    throw error;
  }
}
