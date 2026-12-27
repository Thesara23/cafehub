import { NextResponse } from "next/server";
import { requirePlatformPermission } from "@/lib/access";
import { platformAdminHttpError } from "@/lib/platform-admin/http";
import { accountApprovalService } from "@/lib/account-approval/service";

export async function GET(request: Request) {
  try {
    await requirePlatformPermission(request, "applications.review");
    return NextResponse.json({ applications: await accountApprovalService.listPending() }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const response = platformAdminHttpError(error);
    if (response) return response;
    throw error;
  }
}
