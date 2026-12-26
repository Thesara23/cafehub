import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthRequestError, limitAuth, readAuthBody } from "@/lib/auth-request";
import { IdentityError, identityService } from "@/lib/identity/service";

const schema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.email().trim().max(254).transform(value => value.toLowerCase()),
  password: z.string().min(12).max(128),
});

export async function POST(request: Request) {
  try {
    const body = await readAuthBody(request);
    await limitAuth(request, typeof body?.email === "string" ? body.email.slice(0, 254) : "invalid");
    const parsed = schema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Unable to create account. Check the submitted details." }, { status: 400 });
    await identityService.register(parsed.data);
    return NextResponse.json({ message: "If registration can be completed, check your email for next steps." }, { status: 202 });
  } catch (error) {
    if (error instanceof AuthRequestError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof IdentityError && error.code === "DUPLICATE_EMAIL") return NextResponse.json({ error: "Unable to create an account with those details. Try signing in or resetting your password." }, { status: 409, headers: { "Cache-Control": "no-store" } });
    if (error instanceof IdentityError && error.code === "WEAK_PASSWORD") return NextResponse.json({ error: "Password must be 12 to 128 characters." }, { status: 400 });
    throw error;
  }
}
