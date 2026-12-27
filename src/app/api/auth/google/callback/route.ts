import { NextResponse } from "next/server";
import { clearGoogleSignupModeCookie, createSession, currentUser, googleSignupModeFromRequest, setPendingGoogleSignupCookie, setPendingTwoFactorCookie } from "@/lib/auth";
import { AuthRequestError, limitAuth } from "@/lib/auth-request";
import { identityExtrasService } from "@/lib/identity/extras-service";
import { GoogleOAuthError, googleOAuthService } from "@/lib/identity/google-oauth";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const mode = googleSignupModeFromRequest(request);
  try {
    await limitAuth(request, "google-oauth-callback", false);
    if (url.searchParams.get("error") === "access_denied") {
      await clearGoogleSignupModeCookie();
      return NextResponse.redirect(new URL(`/${mode}?google=cancelled`, request.url), 303);
    }
    const code = url.searchParams.get("code"), state = url.searchParams.get("state");
    if (!code || !state) throw new GoogleOAuthError("INVALID_STATE");
    const actor = await currentUser(request);
    const result = await googleOAuthService.complete(code, state, actor?.id);
    if (result.purpose === "SIGN_UP") {
      await setPendingGoogleSignupCookie(result.pendingToken);
      await clearGoogleSignupModeCookie();
      return NextResponse.redirect(new URL("/register?google=choose-role", request.url), 303);
    }
    if (result.purpose === "SIGN_IN") {
      const pendingToken = await identityExtrasService.createLoginChallengeIfRequired(result.user.id);
      if (pendingToken) {
        await setPendingTwoFactorCookie(pendingToken);
        return NextResponse.redirect(new URL("/login?twoFactor=required", request.url), 303);
      }
      await createSession(result.user.id);
      if (result.user.approvalStatus !== "APPROVED") { await clearGoogleSignupModeCookie(); return NextResponse.redirect(new URL("/approval-status", request.url), 303); }
    }
    await clearGoogleSignupModeCookie();
    return NextResponse.redirect(new URL("/account", request.url), 303);
  } catch (error) {
    await clearGoogleSignupModeCookie();
    if (error instanceof AuthRequestError) return NextResponse.redirect(new URL(`/${mode}?google=try-later`, request.url), 303);
    const code = error instanceof GoogleOAuthError ? error.code.toLowerCase().replaceAll("_", "-") : "unavailable";
    return NextResponse.redirect(new URL(`/${mode}?google=${encodeURIComponent(code)}`, request.url), 303);
  }
}
