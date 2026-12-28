import { NextResponse } from "next/server";
import { z } from "zod";
import { currentUser } from "@/lib/auth";
import { authorizationGuard, AuthorizationError, requireApprovedUser, requireRequestedRole } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { cancelPendingOrder, DomainError, rejectOrder, settleOrder, transitionOrder } from "@/lib/orders";
import { platformAdminService } from "@/lib/platform-admin/service";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("transition"), status: z.enum(["ACCEPTED", "PREPARING", "READY", "COMPLETED"]), expectedStatus: z.enum(["PENDING", "ACCEPTED", "PREPARING", "READY", "COMPLETED", "REJECTED", "CANCELLED"]).optional(), note: z.string().max(500).optional() }),
  z.object({ action: z.literal("settle") }),
  z.object({ action: z.literal("cancel") }),
  z.object({ action: z.literal("reject"), reasonCode: z.enum(["OUT_OF_ITEM", "CAFE_CLOSED", "OTHER"]), itemIds: z.array(z.string().trim().min(1).max(100)).max(100).optional(), note: z.string().trim().max(200).optional(), markUnavailable: z.boolean().default(false) }).superRefine((value, ctx) => {
    if (value.reasonCode === "OUT_OF_ITEM" && (!value.itemIds?.length || new Set(value.itemIds).size !== value.itemIds.length)) ctx.addIssue({ code: "custom", message: "Select at least one unique unavailable item.", path: ["itemIds"] });
    if (value.reasonCode === "OTHER" && (!value.note || value.note.length < 10)) ctx.addIssue({ code: "custom", message: "Enter a reason of at least 10 characters.", path: ["note"] });
    if (value.reasonCode !== "OUT_OF_ITEM" && (value.itemIds?.length || value.markUnavailable)) ctx.addIssue({ code: "custom", message: "Unavailable item options require OUT_OF_ITEM.", path: ["itemIds"] });
  }),
]);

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
    if (parsed.data.action === "reject") {
      const adminOverride = user.platformRole === "ADMIN" ? Boolean(await platformAdminService.requirePermission(user.id, "orders.override")) : false;
      if (user.platformRole === "ADMIN" && !adminOverride) return NextResponse.json({ error: "PLATFORM_PERMISSION_REQUIRED", code: "PLATFORM_PERMISSION_REQUIRED" }, { status: 403 });
      if (!adminOverride) await authorizationGuard(request, "cafe.order.reject", order.cafeId);
      const rejected = await rejectOrder(user.id, id, parsed.data, adminOverride);
      return NextResponse.json(rejected);
    }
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
    const completing = parsed.data.status === "COMPLETED";
    await authorizationGuard(request, completing ? "cafe.order.handoff" : "cafe.order.prepare", order.cafeId);
    if (!parsed.data.expectedStatus) return NextResponse.json({ error: "Choose the current and next order status." }, { status: 400 });
    return NextResponse.json(await transitionOrder(user.id, id, parsed.data.status, parsed.data.expectedStatus, completing ? ["OWNER"] : ["OWNER", "KITCHEN", "MANAGER"], parsed.data.note));
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.code === "APPROVAL_PENDING" || error.code === "APPROVAL_REJECTED" ? error.code : "Order not found.", ...(error.code === "APPROVAL_PENDING" || error.code === "APPROVAL_REJECTED" ? { code: error.code } : {}) }, { status: error.status === 401 ? 401 : error.status === 403 ? 403 : 404 });
    if (error instanceof DomainError) {
      const status = error.code === "NOT_FOUND" ? 404 : error.code === "INVALID_REJECTION" || error.code === "REJECTION_DETAILS_REQUIRED" ? 400 : error.code === "FORBIDDEN" ? (parsed.data.action === "reject" ? 403 : 404) : 409;
      return NextResponse.json({ error: error.message, code: error.code }, { status });
    }
    if (error instanceof Error && error.message === "FORBIDDEN") return NextResponse.json({ error: "Order access denied.", code: "FORBIDDEN" }, { status: parsed.data.action === "reject" ? 403 : 404 });
    throw error;
  }
}
