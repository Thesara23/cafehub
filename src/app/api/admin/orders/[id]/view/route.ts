import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePlatformPermission } from "@/lib/access";
import { platformAdminHttpError } from "@/lib/platform-admin/http";
import { platformAdminService } from "@/lib/platform-admin/service";

const schema = z.object({ reason: z.string().trim().min(10).max(1000) }).strict();

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { actor } = await requirePlatformPermission(request, "orders.view_justified");
    const { id } = await params;
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      await platformAdminService.rejectSensitiveView(actor.id, "ORDER_VIEW", "Order", id);
      return NextResponse.json({ error: "Enter a reason of at least 10 characters before viewing an order." }, { status: 400 });
    }
    const order = await platformAdminService.viewOrder(actor.id, id, parsed.data.reason);
    if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });
    return NextResponse.json({ order }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const response = platformAdminHttpError(error);
    if (response) return response;
    throw error;
  }
}
