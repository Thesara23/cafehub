import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { AuthRequestError, limitAuth } from "@/lib/auth-request";
import { IdentityExtrasError, identityExtrasService } from "@/lib/identity/extras-service";
export async function POST(request: Request) {
  try {
    const user = await currentUser(request);
    if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    await limitAuth(request, user.email);
    return NextResponse.json(await identityExtrasService.setupTwoFactor(user.id), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AuthRequestError) return NextResponse.json({ error: error.message }, { status: error.status, ...(error.retryAfter ? { headers: { "Retry-After": String(error.retryAfter) } } : {}) });
    if (error instanceof IdentityExtrasError && error.code === "PASSWORD_REQUIRED") return NextResponse.json({ error: "Set a local password before setting up two-factor authentication." }, { status: 409 });
    if (error instanceof IdentityExtrasError) return NextResponse.json({ error: error.code }, { status: 409 });
    throw error;
  }
}
