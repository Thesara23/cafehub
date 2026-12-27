import { NextResponse } from "next/server";
import { z } from "zod";
import { authorizationGuard, AuthorizationError } from "@/lib/access";
import { StaffServiceError, staffService } from "@/lib/staff/service";

const roleSchema = z.object({ role: z.enum(["KITCHEN", "WAITER", "MANAGER"]) }).strict();
const privateHeaders = { "Cache-Control": "private, no-store" };

function errorResponse(error: unknown) {
  if (error instanceof AuthorizationError) return NextResponse.json({ error: error.code, code: error.code }, { status: error.status, headers: privateHeaders });
  if (error instanceof StaffServiceError) {
    const status = error.code === "STAFF_NOT_FOUND" ? 404 : error.code === "RATE_LIMITED" ? 429 : 409;
    return NextResponse.json({ error: error.code, code: error.code }, { status, headers: { ...privateHeaders, ...(error.retryAfter ? { "Retry-After": String(error.retryAfter) } : {}) } });
  }
  throw error;
}

export async function PATCH(request: Request, context: { params: Promise<{ cafeId?: string; membershipId?: string }> }) {
  try {
    const { cafeId, membershipId } = await context.params;
    if (!cafeId || !membershipId) return NextResponse.json({ error: "INVALID_STAFF_ROUTE_ID", code: "INVALID_STAFF_ROUTE_ID" }, { status: 400, headers: privateHeaders });
    const { actor } = await authorizationGuard(request, "cafe.staff.manage", cafeId);
    const body = await request.json().catch(() => null);
    if (typeof body === "object" && body !== null && "role" in body && body.role === "OWNER") return NextResponse.json({ error: "OWNER_ROLE_NOT_ALLOWED", code: "OWNER_ROLE_NOT_ALLOWED" }, { status: 400, headers: privateHeaders });
    const parsed = roleSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "INVALID_STAFF_ROLE", code: "INVALID_STAFF_ROLE" }, { status: 400, headers: privateHeaders });
    return NextResponse.json({ member: await staffService.change(cafeId, membershipId, actor.id, parsed.data.role) }, { headers: privateHeaders });
  } catch (error) { return errorResponse(error); }
}

export async function DELETE(request: Request, context: { params: Promise<{ cafeId?: string; membershipId?: string }> }) {
  try {
    const { cafeId, membershipId } = await context.params;
    if (!cafeId || !membershipId) return NextResponse.json({ error: "INVALID_STAFF_ROUTE_ID", code: "INVALID_STAFF_ROUTE_ID" }, { status: 400, headers: privateHeaders });
    const { actor } = await authorizationGuard(request, "cafe.staff.manage", cafeId);
    return NextResponse.json(await staffService.remove(cafeId, membershipId, actor.id), { headers: privateHeaders });
  } catch (error) { return errorResponse(error); }
}
