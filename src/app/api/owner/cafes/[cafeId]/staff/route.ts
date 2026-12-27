import { NextResponse } from "next/server";
import { z } from "zod";
import { authorizationGuard, AuthorizationError } from "@/lib/access";
import { StaffServiceError, staffService } from "@/lib/staff/service";

const addSchema = z.object({ email: z.string().trim().email().max(254), role: z.enum(["KITCHEN", "WAITER", "MANAGER"]) }).strict();
const privateHeaders = { "Cache-Control": "private, no-store" };

function errorResponse(error: unknown) {
  if (error instanceof AuthorizationError) return NextResponse.json({ error: error.code, code: error.code }, { status: error.status, headers: privateHeaders });
  if (error instanceof StaffServiceError) {
    const status = error.code === "USER_NOT_FOUND" || error.code === "STAFF_NOT_FOUND" ? 404 : error.code === "RATE_LIMITED" ? 429 : error.code === "INVALID_STAFF_ROLE" ? 400 : 409;
    return NextResponse.json({ error: error.code, code: error.code }, { status, headers: { ...privateHeaders, ...(error.retryAfter ? { "Retry-After": String(error.retryAfter) } : {}) } });
  }
  throw error;
}

export async function GET(request: Request, context: { params: Promise<{ cafeId?: string }> }) {
  try {
    const { cafeId } = await context.params;
    if (!cafeId) return NextResponse.json({ error: "INVALID_CAFE_ID", code: "INVALID_CAFE_ID" }, { status: 400, headers: privateHeaders });
    await authorizationGuard(request, "cafe.staff.read", cafeId);
    return NextResponse.json(await staffService.list(cafeId), { headers: privateHeaders });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request, context: { params: Promise<{ cafeId?: string }> }) {
  try {
    const { cafeId } = await context.params;
    if (!cafeId) return NextResponse.json({ error: "INVALID_CAFE_ID", code: "INVALID_CAFE_ID" }, { status: 400, headers: privateHeaders });
    const { actor } = await authorizationGuard(request, "cafe.staff.manage", cafeId);
    const body = await request.json().catch(() => null);
    if (typeof body === "object" && body !== null && "role" in body && body.role === "OWNER") return NextResponse.json({ error: "OWNER_ROLE_NOT_ALLOWED", code: "OWNER_ROLE_NOT_ALLOWED" }, { status: 400, headers: privateHeaders });
    const parsed = addSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "INVALID_STAFF_INPUT", code: "INVALID_STAFF_INPUT" }, { status: 400, headers: privateHeaders });
    return NextResponse.json({ member: await staffService.add(cafeId, actor.id, parsed.data.email, parsed.data.role) }, { status: 201, headers: privateHeaders });
  } catch (error) { return errorResponse(error); }
}
