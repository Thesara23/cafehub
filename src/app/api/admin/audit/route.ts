import { NextResponse } from "next/server";
import { requirePlatformPermission } from "@/lib/access";
import { platformAdminHttpError } from "@/lib/platform-admin/http";
import { platformAdminService } from "@/lib/platform-admin/service";

function parseDate(value: string | null) {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function GET(request: Request) {
  try {
    await requirePlatformPermission(request, "audit.view");
    const params = new URL(request.url).searchParams;
    const from = parseDate(params.get("from")), to = parseDate(params.get("to"));
    const rawLimit = params.get("limit"), rawOffset = params.get("offset");
    const limit = rawLimit ? Number(rawLimit) : 50, offset = rawOffset ? Number(rawOffset) : 0;
    if (from === null || to === null || !Number.isInteger(limit) || limit < 1 || limit > 100 || !Number.isInteger(offset) || offset < 0 || (from && to && from > to)) {
      return NextResponse.json({ error: "Audit filters are invalid." }, { status: 400 });
    }
    const logs = await platformAdminService.listAuditLogs({ actorId: params.get("actor") || undefined, action: params.get("action") || undefined, target: params.get("target") || undefined, from, to, offset, limit });
    return NextResponse.json({ logs, offset, limit }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const response = platformAdminHttpError(error);
    if (response) return response;
    throw error;
  }
}
