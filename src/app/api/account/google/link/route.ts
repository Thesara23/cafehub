import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthorizationError, requireApprovedUser } from "@/lib/access";
import { AuthRequestError, limitAuth, readAuthBody } from "@/lib/auth-request";
import { identityExtrasService, IdentityExtrasError } from "@/lib/identity/extras-service";
import { googleOAuthService, GoogleOAuthError } from "@/lib/identity/google-oauth";

const schema = z.object({ password: z.string().min(1).max(128) }).strict();
export async function GET(request: Request) {
  try { const actor = await requireApprovedUser(request); return NextResponse.json({ linked: await identityExtrasService.googleLinked(actor.id) }, { headers: { "Cache-Control": "no-store" } }); }
  catch (error) { if (error instanceof AuthorizationError) return NextResponse.json({ error: error.code, code: error.code }, { status: error.status }); throw error; }
}
export async function POST(request: Request) {
  try {
    const actor = await requireApprovedUser(request);
    await limitAuth(request, actor.email);
    const body = await readAuthBody(request), parsed = schema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Enter your password to link Google." }, { status: 400 });
    await identityExtrasService.linkGoogleAfterPassword(actor.id, parsed.data.password);
    return NextResponse.json({ url: await googleOAuthService.start("LINK", actor.id) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.code, code: error.code }, { status: error.status });
    if (error instanceof AuthRequestError) return NextResponse.json({ error: error.message }, { status: error.status, ...(error.retryAfter ? { headers: { "Retry-After": String(error.retryAfter) } } : {}) });
    if (error instanceof IdentityExtrasError) return NextResponse.json({ error: error.code }, { status: 401 });
    if (error instanceof GoogleOAuthError) return NextResponse.json({ error: error.code }, { status: error.code === "NOT_CONFIGURED" ? 503 : 400 });
    throw error;
  }
}
