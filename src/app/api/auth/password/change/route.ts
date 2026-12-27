import { NextResponse } from "next/server";
import { z } from "zod";
import { currentUser, setSessionCookie } from "@/lib/auth";
import { AuthRequestError, limitAuth, readAuthBody } from "@/lib/auth-request";
import { IdentityError, identityService } from "@/lib/identity/service";

const schema = z.object({ currentPassword: z.string().min(1).max(128), newPassword: z.string().min(12).max(128), client: z.literal("mobile").optional() });

export async function POST(request: Request) {
  try {
    const user = await currentUser(request);
    if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    if (user.approvalStatus === "REJECTED") return NextResponse.json({ error: "APPROVAL_REJECTED", code: "APPROVAL_REJECTED" }, { status: 403, headers: { "Cache-Control": "no-store" } });
    const body = await readAuthBody(request);
    await limitAuth(request, user.email);
    const parsed = schema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Password details are invalid." }, { status: 400 });
    const token = await identityService.changePassword(user.id, parsed.data.currentPassword, parsed.data.newPassword);
    if (parsed.data.client === "mobile") return NextResponse.json({ ok: true, token }, { headers: { "Cache-Control": "no-store" } });
    await setSessionCookie(token);
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AuthRequestError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof IdentityError && error.code === "WEAK_PASSWORD") return NextResponse.json({ error: "Password must be 12 to 128 characters." }, { status: 400 });
    if (error instanceof IdentityError && error.code === "INVALID_CREDENTIALS") return NextResponse.json({ error: "Current password is incorrect." }, { status: 401 });
    if (error instanceof IdentityError && error.code === "SESSION_CHANGED") return NextResponse.json({ error: "Password changed in another request. Sign in again." }, { status: 409 });
    throw error;
  }
}
