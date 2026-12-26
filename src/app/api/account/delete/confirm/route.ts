import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthRequestError, limitAuth, readAuthBody } from "@/lib/auth-request";
import { hashOpaqueToken } from "@/lib/identity/crypto";
import { IdentityExtrasError, identityExtrasService } from "@/lib/identity/extras-service";
import { clearSession } from "@/lib/auth";
const schema = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) }).strict();
export async function POST(request: Request) {
  try {
    const parsed = schema.safeParse(await readAuthBody(request));
    const key = parsed.success ? `account-delete:${hashOpaqueToken(parsed.data.token)}` : "account-delete:invalid";
    await limitAuth(request, key);
    if (!parsed.success) return NextResponse.json({ error: "Confirmation link is invalid or expired." }, { status: 400 });
    await identityExtrasService.confirmAccountDeletion(parsed.data.token);
    await clearSession(request);
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AuthRequestError) return NextResponse.json({ error: "Please wait before trying again." }, { status: error.status, ...(error.retryAfter ? { headers: { "Retry-After": String(error.retryAfter) } } : {}) });
    if (error instanceof IdentityExtrasError && error.code === "SOLE_OWNER") return NextResponse.json({ error: `Transfer ownership of these active cafés first: ${(error.details ?? []).join(", ")}.` }, { status: 409 });
    if (error instanceof IdentityExtrasError) return NextResponse.json({ error: "Confirmation link is invalid or expired." }, { status: 400 });
    throw error;
  }
}
