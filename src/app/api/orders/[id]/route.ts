import { NextResponse } from "next/server";
import { z } from "zod";
import { currentUser } from "@/lib/auth";
import { authorizationGuard, AuthorizationError, requireApprovedUser, requireRequestedRole } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { cancelPendingOrder, DomainError, settleOrder, transitionOrder } from "@/lib/orders";

const schema = z.object({
  action: z.enum(["transition", "settle", "cancel"]),
  status: z.enum(["ACCEPTED", "PREPARING", "READY", "COMPLETED", "REJECTED"]).optional(),
  expectedStatus: z.enum(["PENDING", "ACCEPTED", "PREPARING", "READY", "COMPLETED", "REJECTED", "CANCELLED"]).optional(),
  note: z.string().max(500).optional(),
});

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  let actor;
  try { actor = await requireApprovedUser(request); }
  catch (error) { if (error instanceof AuthorizationError) return NextResponse.json({ error: error.code, code: error.code }, { status: error.status }); throw error; }
  const { id } = await params;
  const order = await prisma.order.findUnique({ where: { id }, include: { cafe: true, lines: true, events: { orderBy: { createdAt: "asc" } } } });
  if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });
  if (order.customerId === actor.id) {
    try { await requireRequestedRole(request, "CUSTOMER"); }
    catch (error) { if (error instanceof AuthorizationError) return NextResponse.json({ error: error.code, code: error.code }, { status: error.status }); throw error; }
  }
  try {
    await authorizationGuard(request, "cafe.orders.read", order.cafeId, order.customerId);
    return NextResponse.json(order);
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.code === "APPROVAL_PENDING" || error.code === "APPROVAL_REJECTED" ? error.code : "Order not found.", ...(error.code === "APPROVAL_PENDING" || error.code === "APPROVAL_REJECTED" ? { code: error.code } : {}) }, { status: error.status === 401 ? 401 : error.status === 403 ? 403 : 404 });
    throw error;
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  let user;
  try { user = await requireApprovedUser(request); }
  catch (error) { if (error instanceof AuthorizationError) return NextResponse.json({ error: error.code, code: error.code }, { status: error.status }); throw error; }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid order action." }, { status: 400 });
  const { id } = await params;
  const order = await prisma.order.findUnique({ where: { id } });
  if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });
  try {
    if (parsed.data.action === "cancel") {
      if (order.customerId !== user.id) return NextResponse.json({ error: "Order not found." }, { status: 404 });
      await requireRequestedRole(request, "CUSTOMER");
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
    if (!parsed.data.expectedStatus) return NextResponse.json({ error: "Choose the current and next order status." }, { status: 400 });
    return NextResponse.json(await transitionOrder(user.id, id, parsed.data.status, parsed.data.expectedStatus, completing ? ["OWNER"] : ["OWNER", "KITCHEN", "MANAGER"], parsed.data.note));
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.code === "APPROVAL_PENDING" || error.code === "APPROVAL_REJECTED" ? error.code : "Order not found.", ...(error.code === "APPROVAL_PENDING" || error.code === "APPROVAL_REJECTED" ? { code: error.code } : {}) }, { status: error.status === 401 ? 401 : error.status === 403 ? 403 : 404 });
    if (error instanceof DomainError) return NextResponse.json({ error: error.message, code: error.code }, { status: error.code === "FORBIDDEN" ? 404 : 409 });
    if (error instanceof Error && error.message === "FORBIDDEN") return NextResponse.json({ error: "Order not found." }, { status: 404 });
    throw error;
  }
}
