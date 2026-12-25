import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthRequestError, limitAuth, readAuthBody } from "@/lib/auth-request";
import { identityService } from "@/lib/identity/service";

const schema = z.object({ token: z.string().min(32).max(128) });

export async function POST(request: Request) {
  try {
    const body = await readAuthBody(request);
    await limitAuth(request, typeof body?.token === "string" ? body.token.slice(0, 128) : "invalid-token");
    const parsed = schema.safeParse(body);
    if (!parsed.success || !await identityService.verifyEmail(parsed.data.token)) {
      return NextResponse.json({ error: "The verification link is invalid or expired." }, { status: 400 });
    }
    return NextResponse.json({ message: "Email verified." }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AuthRequestError) return NextResponse.json({ error: error.message }, { status: error.status });
    throw error;
  }
}
