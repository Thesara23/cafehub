import { NextResponse } from "next/server";
import { z } from "zod";
import { currentUser } from "@/lib/auth";
import { authorizationGuard, AuthorizationError } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { cancelPendingOrder, DomainError, settleOrder, transitionOrder } from "@/lib/orders";

const schema = z.object({
  action: z.enum(["transition", "settle", "cancel"]),
  status: z.enum(["ACCEPTED", "PREPARING", "READY", "COMPLETED", "REJECTED"]).optional(),
  note: z.string().max(500).optional(),
});

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const order = await prisma.order.findUnique({ where: { id }, include: { cafe: true, lines: true, events: { orderBy: { createdAt: "asc" } } } });
  if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });
  try {
    await authorizationGuard(request, "cafe.orders.read", order.cafeId, order.customerId);
    return NextResponse.json(order);
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: "Order not found." }, { status: error.status === 401 ? 401 : error.status === 403 ? 403 : 404 });
    throw error;
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser(request);
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid order action." }, { status: 400 });
  const { id } = await params;
  const order = await prisma.order.findUnique({ where: { id } });
  if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });
  try {
    if (parsed.data.action === "cancel") {
      if (order.customerId !== user.id) return NextResponse.json({ error: "Order not found." }, { status: 404 });
      await authorizationGuard(request, "cafe.orders.read", order.cafeId, order.customerId);
      return NextResponse.json(await cancelPendingOrder(user.id, id));
    }
    if (parsed.data.action === "settle") {
      await authorizationGuard(request, "cafe.order.settle", order.cafeId);
      return NextResponse.json(await settleOrder(user.id, id));
    }
    if (!parsed.data.status) return NextResponse.json({ error: "Choose a status." }, { status: 400 });
    const completing = parsed.data.status === "COMPLETED";
    await authorizationGuard(request, completing ? "cafe.order.handoff" : "cafe.order.prepare", order.cafeId);
    return NextResponse.json(await transitionOrder(user.id, id, parsed.data.status, completing ? ["OWNER"] : ["OWNER", "KITCHEN", "MANAGER"], parsed.data.note));
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: "Order not found." }, { status: error.status === 401 ? 401 : error.status === 403 ? 403 : 404 });
    if (error instanceof DomainError) return NextResponse.json({ error: error.message, code: error.code }, { status: error.code === "FORBIDDEN" ? 404 : 409 });
    if (error instanceof Error && error.message === "FORBIDDEN") return NextResponse.json({ error: "Order not found." }, { status: 404 });
    throw error;
  }
}
