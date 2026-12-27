import { NextResponse } from "next/server";
import { requirePlatformPermission } from "@/lib/access";
import { platformAdminHttpError } from "@/lib/platform-admin/http";
import { platformAdminService } from "@/lib/platform-admin/service";

export async function GET(request: Request) {
  try {
    const { actor } = await requirePlatformPermission(request, "users.manage");
    const query = new URL(request.url).searchParams.get("q") ?? "";
    return NextResponse.json({ users: await platformAdminService.searchUsers(actor.id, query) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const response = platformAdminHttpError(error);
    if (response) return response;
    throw error;
  }
}
