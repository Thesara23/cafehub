import { NextResponse } from "next/server";
import { AuthorizationError, requireApprovedUser } from "@/lib/access";
import { AuthRequestError, limitAuth } from "@/lib/auth-request";
import { IdentityExtrasError, identityExtrasService } from "@/lib/identity/extras-service";
export async function POST(request: Request) {
  try {
    const user = await requireApprovedUser(request);
    await limitAuth(request, user.email);
    return NextResponse.json(await identityExtrasService.setupTwoFactor(user.id), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.code, code: error.code }, { status: error.status });
    if (error instanceof AuthRequestError) return NextResponse.json({ error: error.message }, { status: error.status, ...(error.retryAfter ? { headers: { "Retry-After": String(error.retryAfter) } } : {}) });
    if (error instanceof IdentityExtrasError && error.code === "PASSWORD_REQUIRED") return NextResponse.json({ error: "Set a local password before setting up two-factor authentication." }, { status: 409 });
    if (error instanceof IdentityExtrasError) return NextResponse.json({ error: error.code }, { status: 409 });
    throw error;
  }
}
