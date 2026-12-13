import { NextResponse } from "next/server";
import { z } from "zod";
import { currentUser } from "@/lib/auth";
import { canReadOrder } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { cancelPendingOrder, DomainError, settleOrder, transitionOrder } from "@/lib/orders";

const schema = z.object({
  action: z.enum(["transition", "settle", "cancel"]),
  status: z.enum(["ACCEPTED", "PREPARING", "READY", "COMPLETED", "REJECTED"]).optional(),
  note: z.string().max(500).optional(),
});

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser(req);
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const { id } = await params;
  const order = await prisma.order.findUnique({
    where: { id },
    include: { cafe: true, lines: true, events: { orderBy: { createdAt: "asc" } } },
  });
  if (!order || !await canReadOrder(user.id, order)) return NextResponse.json({ error: "Order not found." }, { status: 404 });
  return NextResponse.json(order);
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser(req);
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid order action." }, { status: 400 });
  const { id } = await params;
  const order = await prisma.order.findUnique({ where: { id } });
  if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });
  try {
    let result;
    if (parsed.data.action === "cancel") result = await cancelPendingOrder(user.id, id);
    else if (parsed.data.action === "settle") result = await settleOrder(user.id, id);
    else if (parsed.data.status) result = await transitionOrder(user.id, id, parsed.data.status, ["OWNER", "KITCHEN"], parsed.data.note);
    else return NextResponse.json({ error: "Choose a status." }, { status: 400 });
    return NextResponse.json(result);
  } catch (e) {
    if (e instanceof DomainError) return NextResponse.json({ error: e.message, code: e.code }, { status: e.code === "FORBIDDEN" ? 403 : 409 });
    if (e instanceof Error && e.message === "FORBIDDEN") return NextResponse.json({ error: e.message }, { status: 403 });
    throw e;
  }
}
