import { NextResponse } from "next/server";
import { z } from "zod";
import { clearPendingGoogleSignupCookie, createSession, pendingGoogleSignupCookie } from "@/lib/auth";
import { limitAuth, readAuthBody } from "@/lib/auth-request";
import { identityService } from "@/lib/identity/service";
import { GoogleOAuthError, googleOAuthService } from "@/lib/identity/google-oauth";

const schema = z.object({ requestedRole: z.enum(["CUSTOMER", "CAFE_OWNER"]) }).strict();

export async function POST(request: Request) {
  try {
    const body = schema.safeParse(await readAuthBody(request));
    const token = await pendingGoogleSignupCookie(request);
    await limitAuth(request, token ? "google-signup-complete" : "google-signup-invalid");
    if (!body.success || !token) return NextResponse.json({ error: "Choose a role and restart Google sign-up." }, { status: 400, headers: { "Cache-Control": "no-store" } });
    const user = await googleOAuthService.completeSignup(token, body.data.requestedRole);
    if (!user.emailVerifiedAt) await identityService.requestEmailVerification(user.email);
    await createSession(user.id);
    await clearPendingGoogleSignupCookie();
    return NextResponse.json({ approvalStatus: user.approvalStatus, message: "Your request is waiting for approval." }, { status: 202, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof GoogleOAuthError) {
      const status = error.code === "PENDING_SIGNUP_INVALID" ? 400 : error.code === "ACCOUNT_LINK_REQUIRED" ? 409 : 400;
      return NextResponse.json({ error: error.code === "ACCOUNT_LINK_REQUIRED" ? "An account with this email already exists. Sign in with your password, then link Google from Account settings." : "Google sign-up expired. Start again." }, { status, headers: { "Cache-Control": "no-store" } });
    }
    throw error;
  }
}
