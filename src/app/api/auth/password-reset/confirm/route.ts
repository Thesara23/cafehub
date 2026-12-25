import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthRequestError, limitAuth, readAuthBody } from "@/lib/auth-request";
import { IdentityError, identityService } from "@/lib/identity/service";

const schema = z.object({ token: z.string().min(32).max(128), password: z.string().min(12).max(128) });

export async function POST(request: Request) {
  try {
    const body = await readAuthBody(request);
    await limitAuth(request, typeof body?.token === "string" ? body.token.slice(0, 128) : "invalid-token");
    const parsed = schema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "The reset link or password is invalid." }, { status: 400 });
    if (!await identityService.confirmPasswordReset(parsed.data.token, parsed.data.password)) {
      return NextResponse.json({ error: "The reset link or password is invalid." }, { status: 400 });
    }
    return NextResponse.json({ message: "Password updated. Sign in with your new password." }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AuthRequestError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof IdentityError && error.code === "WEAK_PASSWORD") return NextResponse.json({ error: "Password must be 12 to 128 characters." }, { status: 400 });
    throw error;
  }
}
