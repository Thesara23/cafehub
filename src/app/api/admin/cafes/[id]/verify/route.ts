import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePlatformPermission } from "@/lib/access";
import { platformAdminHttpError } from "@/lib/platform-admin/http";
import { platformAdminService } from "@/lib/platform-admin/service";

const schema = z.object({ action: z.enum(["verify", "reject", "suspend", "restore"]), reason: z.string().trim().min(10).max(1000) }).strict();
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  let actorId: string;
  try { ({ actor: { id: actorId } } = await requirePlatformPermission(req, "cafes.verify")); }
  catch (error) {
    const response = platformAdminHttpError(error);
    if (response) return response;
    throw error;
  }
  const { id } = await params;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    await platformAdminService.recordRejectedAction(actorId, "CAFE_ACTION", "Cafe", id, null);
    return NextResponse.json({ error: "Choose an action and enter a reason of at least 10 characters." }, { status: 400 });
  }
  const cafe = await platformAdminService.setCafeStatus(actorId, id, parsed.data.action, parsed.data.reason);
  if (!cafe) {
    await platformAdminService.recordRejectedAction(actorId, "CAFE_ACTION", "Cafe", id, parsed.data.reason);
    return NextResponse.json({ error: "Café not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true, cafe });
}
