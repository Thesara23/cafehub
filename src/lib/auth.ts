import { cookies } from "next/headers";
import { identityService } from "@/lib/identity/service";

const cookieName = "cafehub_session";
const pendingTwoFactorCookieName = "cafehub_pending_2fa";
const pendingGoogleSignupCookieName = "cafehub_pending_google_signup";
const googleSignupModeCookieName = "cafehub_google_signup_mode";
const cookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 604800,
};
const pendingTwoFactorCookieOptions = { ...cookieOptions, maxAge: 300 };
const pendingGoogleSignupCookieOptions = { ...cookieOptions, maxAge: 600 };

async function tokenFor(request?: Request) {
  const header = request?.headers.get("authorization");
  if (header !== null && header !== undefined) return /^Bearer ([A-Za-z0-9_-]+)$/i.exec(header)?.[1];
  if (request) return request.headers.get("cookie")?.split(";").map(value => value.trim()).find(value => value.startsWith(cookieName + "="))?.slice(cookieName.length + 1);
  return (await cookies()).get(cookieName)?.value;
}

export async function currentUser(request?: Request) {
  const token = await tokenFor(request);
  if (!token) return null;
  return identityService.currentSession(token);
}

export async function createSessionToken(userId: string) {
  return identityService.createSession(userId);
}

export async function setSessionCookie(token: string) {
  (await cookies()).set(cookieName, token, cookieOptions);
}

export async function createSession(userId: string, existingToken?: string) {
  const token = existingToken ?? await createSessionToken(userId);
  await setSessionCookie(token);
  return token;
}

export async function clearSession(request?: Request) {
  const user = await currentUser(request);
  if (user) await identityService.revokeAllSessions(user.id);
  (await cookies()).delete(cookieName);
}

export async function setPendingTwoFactorCookie(token: string) {
  (await cookies()).set(pendingTwoFactorCookieName, token, pendingTwoFactorCookieOptions);
}

export async function pendingTwoFactorCookie(request?: Request) {
  if (request) return request.headers.get("cookie")?.split(";").map(value => value.trim()).find(value => value.startsWith(pendingTwoFactorCookieName + "="))?.slice(pendingTwoFactorCookieName.length + 1);
  return (await cookies()).get(pendingTwoFactorCookieName)?.value;
}

export async function clearPendingTwoFactorCookie() {
  (await cookies()).delete(pendingTwoFactorCookieName);
}

export async function setPendingGoogleSignupCookie(token: string) {
  (await cookies()).set(pendingGoogleSignupCookieName, token, pendingGoogleSignupCookieOptions);
}

export async function pendingGoogleSignupCookie(request?: Request) {
  if (request) return request.headers.get("cookie")?.split(";").map(value => value.trim()).find(value => value.startsWith(pendingGoogleSignupCookieName + "="))?.slice(pendingGoogleSignupCookieName.length + 1);
  return (await cookies()).get(pendingGoogleSignupCookieName)?.value;
}

export async function clearPendingGoogleSignupCookie() {
  (await cookies()).delete(pendingGoogleSignupCookieName);
}

export async function setGoogleSignupModeCookie(mode: "register") {
  (await cookies()).set(googleSignupModeCookieName, mode, pendingGoogleSignupCookieOptions);
}

export function googleSignupModeFromRequest(request: Request) {
  return request.headers.get("cookie")?.split(";").map(value => value.trim()).find(value => value.startsWith(googleSignupModeCookieName + "="))?.slice(googleSignupModeCookieName.length + 1) === "register" ? "register" : "login";
}

export async function clearGoogleSignupModeCookie() {
  (await cookies()).delete(googleSignupModeCookieName);
}
