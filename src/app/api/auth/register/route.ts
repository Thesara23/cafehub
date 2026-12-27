import { NextResponse } from "next/server";
import { z } from "zod";
import { createSession, createSessionToken } from "@/lib/auth";
import { AuthRequestError, limitAuth, readAuthBody } from "@/lib/auth-request";
import { IdentityError, identityService } from "@/lib/identity/service";

const schema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.email().trim().max(254).transform(value => value.toLowerCase()),
  password: z.string().min(12).max(128),
  requestedRole: z.enum(["CUSTOMER", "CAFE_OWNER"]),
  client: z.literal("mobile").optional(),
});

export async function POST(request: Request) {
  try {
    const body = await readAuthBody(request);
    await limitAuth(request, typeof body?.email === "string" ? body.email.slice(0, 254) : "invalid");
    const parsed = schema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Unable to create account. Check the submitted details." }, { status: 400 });
    const user = await identityService.register(parsed.data);
    if (parsed.data.client === "mobile") {
      const token = await createSessionToken(user.id);
      return NextResponse.json({ id: user.id, name: user.name, token, approvalStatus: user.approvalStatus, message: "Your request is waiting for approval." }, { status: 202, headers: { "Cache-Control": "no-store" } });
    }
    await createSession(user.id);
    return NextResponse.json({ message: "Your request is waiting for approval.", approvalStatus: user.approvalStatus }, { status: 202, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AuthRequestError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof IdentityError && error.code === "DUPLICATE_EMAIL") return NextResponse.json({ error: "Unable to create an account with those details. Try signing in or resetting your password." }, { status: 409, headers: { "Cache-Control": "no-store" } });
    if (error instanceof IdentityError && error.code === "WEAK_PASSWORD") return NextResponse.json({ error: "Password must be 12 to 128 characters." }, { status: 400 });
    if (error instanceof IdentityError && error.code === "INVALID_REQUESTED_ROLE") return NextResponse.json({ error: "Choose customer or café owner." }, { status: 400 });
    throw error;
  }
}
