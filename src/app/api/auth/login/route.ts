import { NextResponse } from "next/server";
import { z } from "zod";
import { createSession, createSessionToken } from "@/lib/auth";
import { AuthRequestError, limitAuth, readAuthBody } from "@/lib/auth-request";
import { identityService } from "@/lib/identity/service";
import { identityExtrasService } from "@/lib/identity/extras-service";

const schema = z.object({ email: z.email().trim().max(254).transform(value => value.toLowerCase()), password: z.string().min(1).max(128), client: z.literal("mobile").optional() });

export async function POST(request: Request) {
  try {
    const body = await readAuthBody(request);
    await limitAuth(request, typeof body?.email === "string" ? body.email.slice(0, 254) : "invalid");
    const parsed = schema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Unable to authenticate." }, { status: 400 });
    const { email, password, client } = parsed.data;
    const profile = await identityService.login(email, password);
    if (!profile) return NextResponse.json({ error: "Unable to authenticate." }, { status: 401 });
    const pendingToken = await identityExtrasService.createLoginChallengeIfRequired(profile.id);
    if (pendingToken) {
      return NextResponse.json({ twoFactorRequired: true, pendingToken }, { status: 202, headers: { "Cache-Control": "no-store" } });
    }
    if (client === "mobile") {
      const token = await createSessionToken(profile.id);
      return NextResponse.json({ id: profile.id, name: profile.name, token, approvalStatus: profile.approvalStatus }, { headers: { "Cache-Control": "no-store" } });
    }
    await createSession(profile.id);
    return NextResponse.json({ id: profile.id, name: profile.name, approvalStatus: profile.approvalStatus }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AuthRequestError) return NextResponse.json({ error: error.message }, {
      status: error.status,
      headers: { "Cache-Control": "no-store", ...(error.retryAfter ? { "Retry-After": String(error.retryAfter) } : {}) },
    });
    throw error;
  }
}
