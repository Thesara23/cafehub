import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePlatformPermission } from "@/lib/access";
import { platformAdminHttpError } from "@/lib/platform-admin/http";
import { platformAdminService } from "@/lib/platform-admin/service";

const schema = z.object({ decision: z.enum(["dismiss", "hide", "remove"]), reason: z.string().trim().min(10).max(1000) }).strict();

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { actor } = await requirePlatformPermission(request, "moderation.review");
    const parsed = schema.safeParse(await request.json().catch(() => null));
    const { id } = await params;
    if (!parsed.success) {
      await platformAdminService.recordRejectedAction(actor.id, "MODERATION_DECISION", "ModerationReport", id, null);
      return NextResponse.json({ error: "Choose a moderation decision and enter a reason of at least 10 characters." }, { status: 400 });
    }
    const report = await platformAdminService.decideReport(actor.id, id, parsed.data.decision, parsed.data.reason);
    if (!report) {
      await platformAdminService.recordRejectedAction(actor.id, "MODERATION_DECISION", "ModerationReport", id, parsed.data.reason);
      return NextResponse.json({ error: "Report not found." }, { status: 404 });
    }
    return NextResponse.json({ report });
  } catch (error) {
    const response = platformAdminHttpError(error);
    if (response) return response;
    throw error;
  }
}
