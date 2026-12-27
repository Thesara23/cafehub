import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePlatformPermission } from "@/lib/access";
import { platformAdminHttpError } from "@/lib/platform-admin/http";
import { platformAdminService } from "@/lib/platform-admin/service";

const schema = z.object({ reason: z.string().trim().min(10).max(1000) }).strict();

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { actor } = await requirePlatformPermission(request, "messages.view_justified");
    const { id } = await params;
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      await platformAdminService.rejectSensitiveView(actor.id, "MESSAGE_VIEW", "Message", id);
      return NextResponse.json({ error: "Enter a reason of at least 10 characters before requesting message access." }, { status: 400 });
    }
    await platformAdminService.recordMessagePlaceholder(actor.id, id, parsed.data.reason);
    return NextResponse.json({ error: "Message support access is not available yet." }, { status: 501 });
  } catch (error) {
    const response = platformAdminHttpError(error);
    if (response) return response;
    throw error;
  }
}
