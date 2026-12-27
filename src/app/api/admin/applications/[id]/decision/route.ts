import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePlatformPermission } from "@/lib/access";
import { platformAdminHttpError } from "@/lib/platform-admin/http";
import { AccountApprovalError, accountApprovalService } from "@/lib/account-approval/service";

const schema = z.object({ decision: z.enum(["APPROVED", "REJECTED"]), reason: z.string().max(1000).optional() }).strict();

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { actor } = await requirePlatformPermission(request, "applications.review");
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Application decision is invalid." }, { status: 400 });
    const { id } = await params;
    const result = await accountApprovalService.decide(actor.id, id, parsed.data.decision, parsed.data.reason);
    return NextResponse.json({ ok: true, decision: result.decision }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AccountApprovalError) {
      const status = error.code === "APPLICATION_NOT_FOUND" ? 404 : error.code === "APPLICATION_ALREADY_DECIDED" ? 409 : 400;
      return NextResponse.json({ error: error.code }, { status });
    }
    const response = platformAdminHttpError(error);
    if (response) return response;
    throw error;
  }
}
