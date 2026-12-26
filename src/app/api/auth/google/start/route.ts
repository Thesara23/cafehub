import { NextResponse } from "next/server";
import { AuthRequestError, limitAuth } from "@/lib/auth-request";
import { GoogleOAuthError, googleOAuthService } from "@/lib/identity/google-oauth";
export async function GET(request: Request) {
  try {
    await limitAuth(request, "google-oauth-start", false);
    return NextResponse.redirect(await googleOAuthService.start("SIGN_IN", null), 302);
  } catch (error) {
    const code = error instanceof GoogleOAuthError ? error.code.toLowerCase().replaceAll("_", "-") : "unavailable";
    if (error instanceof AuthRequestError) return NextResponse.json({ error: "Please wait before trying Google sign-in again." }, { status: 429, headers: { "Retry-After": String(error.retryAfter ?? 60), "Cache-Control": "no-store" } });
    return NextResponse.redirect(new URL(`/login?google=${encodeURIComponent(code)}`, request.url), 303);
  }
}
