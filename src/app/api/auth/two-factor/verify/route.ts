import { NextResponse } from "next/server";
import { z } from "zod";
import { clearPendingTwoFactorCookie, createSession, pendingTwoFactorCookie } from "@/lib/auth";
import { AuthRequestError, limitAuth, readAuthBody } from "@/lib/auth-request";
import { IdentityExtrasError, identityExtrasService } from "@/lib/identity/extras-service";

const schema = z.object({ pendingToken: z.string().regex(/^[A-Za-z0-9_-]{43}$/).optional(), code: z.string().min(6).max(64), client: z.literal("mobile").optional() }).strict();
export async function POST(request: Request) {
  try {
    const body = await readAuthBody(request), parsed = schema.safeParse(body);
    const pendingToken = parsed.success ? parsed.data.pendingToken ?? await pendingTwoFactorCookie(request) : undefined;
    const account = pendingToken ? await identityExtrasService.pendingTwoFactorAccount(pendingToken) ?? pendingToken : "invalid-two-factor";
    await limitAuth(request, account);
    if (!parsed.success || !pendingToken) return NextResponse.json({ error: "Invalid verification request." }, { status: 400 });
    const result = await identityExtrasService.verifyPendingTwoFactor(pendingToken, parsed.data.code);
    if (parsed.data.client === "mobile") return NextResponse.json({ id: result.user.id, name: result.user.name, token: result.token, approvalStatus: result.user.approvalStatus }, { headers: { "Cache-Control": "no-store" } });
    await createSession(result.user.id, result.token);
    await clearPendingTwoFactorCookie();
    return NextResponse.json({ id: result.user.id, name: result.user.name, approvalStatus: result.user.approvalStatus }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AuthRequestError) return NextResponse.json({ error: error.message }, { status: error.status, ...(error.retryAfter ? { headers: { "Retry-After": String(error.retryAfter) } } : {}) });
    if (error instanceof IdentityExtrasError) return NextResponse.json({ error: "Verification failed. Check the code and try again." }, { status: 401 });
    throw error;
  }
}
