import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePlatformPermission } from "@/lib/access";
import { platformAdminHttpError } from "@/lib/platform-admin/http";
import { platformAdminService } from "@/lib/platform-admin/service";

const schema = z.object({ action: z.enum(["suspend", "restore"]), reason: z.string().trim().min(10).max(1000) }).strict();

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { actor } = await requirePlatformPermission(request, "users.manage");
    const parsed = schema.safeParse(await request.json().catch(() => null));
    const { id } = await params;
    if (!parsed.success) {
      await platformAdminService.recordRejectedAction(actor.id, "USER_STATUS", "User", id, null);
      return NextResponse.json({ error: "Choose suspend or restore and enter a reason of at least 10 characters." }, { status: 400 });
    }
    const user = await platformAdminService.setUserSuspension(actor.id, id, parsed.data.action, parsed.data.reason);
    if (!user) {
      await platformAdminService.recordRejectedAction(actor.id, "USER_STATUS", "User", id, parsed.data.reason);
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }
    return NextResponse.json({ user }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const response = platformAdminHttpError(error);
    if (response) return response;
    throw error;
  }
}
