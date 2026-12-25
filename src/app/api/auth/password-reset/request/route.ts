import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthRequestError, limitAuth, readAuthBody } from "@/lib/auth-request";
import { identityService } from "@/lib/identity/service";

const schema = z.object({ email: z.email().trim().max(254).transform(value => value.toLowerCase()) });
const message = "If an account exists for that email, password reset instructions will be sent.";

export async function POST(request: Request) {
  try {
    const body = await readAuthBody(request);
    await limitAuth(request, typeof body?.email === "string" ? body.email.slice(0, 254) : "invalid");
    const parsed = schema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ message }, { status: 202 });
    await identityService.requestPasswordReset(parsed.data.email);
    return NextResponse.json({ message }, { status: 202, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AuthRequestError) return NextResponse.json({ message }, { status: error.status, headers: { "Cache-Control": "no-store" } });
    throw error;
  }
}
