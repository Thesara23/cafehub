import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthRequestError, limitAuth, readAuthBody } from "@/lib/auth-request";
import { identityService } from "@/lib/identity/service";
import { resetRequestMessage as message } from "@/lib/identity/messages";

const schema = z.object({ email: z.email().trim().max(254).transform(value => value.toLowerCase()) });
const accepted = () => NextResponse.json({ message }, { status: 200, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  try {
    const body = await readAuthBody(request);
    let allowed = true;
    try {
      await limitAuth(request, typeof body?.email === "string" ? body.email.slice(0, 254) : "invalid");
    } catch (error) {
      if (!(error instanceof AuthRequestError) || error.status !== 429) throw error;
      allowed = false;
    }
    const parsed = schema.safeParse(body);
    if (!parsed.success) return accepted();
    await identityService.requestPasswordReset(parsed.data.email, allowed);
    return accepted();
  } catch (error) {
    if (error instanceof AuthRequestError && error.status !== 429) return NextResponse.json({ error: error.message }, { status: error.status, headers: { "Cache-Control": "no-store" } });
    // Neither account-specific delivery failures nor throttle state may change the public response.
    if (!(error instanceof AuthRequestError)) console.error("Password reset request could not be processed.");
    return accepted();
  }
}
