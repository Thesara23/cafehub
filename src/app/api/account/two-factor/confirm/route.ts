import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthorizationError, requireApprovedUser } from "@/lib/access";
import { AuthRequestError, limitAuth, readAuthBody } from "@/lib/auth-request";
import { IdentityExtrasError, identityExtrasService } from "@/lib/identity/extras-service";
const schema = z.object({ code: z.string().regex(/^\d{6}$/) }).strict();
export async function POST(request: Request) {
  try {
    const user = await requireApprovedUser(request);
    await limitAuth(request, user.email);
    const parsed = schema.safeParse(await readAuthBody(request));
    if (!parsed.success) return NextResponse.json({ error: "Enter a six-digit code." }, { status: 400 });
    return NextResponse.json({ recoveryCodes: await identityExtrasService.confirmTwoFactor(user.id, parsed.data.code) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.code, code: error.code }, { status: error.status });
    if (error instanceof AuthRequestError) return NextResponse.json({ error: error.message }, { status: error.status, ...(error.retryAfter ? { headers: { "Retry-After": String(error.retryAfter) } } : {}) });
    if (error instanceof IdentityExtrasError) return NextResponse.json({ error: error.code }, { status: 400 });
    throw error;
  }
}
