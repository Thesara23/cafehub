import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthorizationError, requireApprovedUser } from "@/lib/access";
import { AuthRequestError, limitAuth, readAuthBody } from "@/lib/auth-request";
import { identityExtrasService } from "@/lib/identity/extras-service";
const schema = z.object({ emailNotificationsEnabled: z.boolean().optional(), marketingEnabled: z.boolean().optional() }).strict().refine(value => Object.keys(value).length > 0);
export async function GET(request: Request) {
  try {
    const user = await requireApprovedUser(request);
    await limitAuth(request, user.email);
    return NextResponse.json(await identityExtrasService.getPreferences(user.id), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.code, code: error.code }, { status: error.status });
    if (error instanceof AuthRequestError) return NextResponse.json({ error: error.message }, { status: error.status });
    throw error;
  }
}
export async function PATCH(request: Request) {
  try {
    const user = await requireApprovedUser(request);
    await limitAuth(request, user.email);
    const parsed = schema.safeParse(await readAuthBody(request));
    if (!parsed.success) return NextResponse.json({ error: "Only emailNotificationsEnabled and marketingEnabled booleans are accepted." }, { status: 400 });
    return NextResponse.json(await identityExtrasService.setPreferences(user.id, parsed.data), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.code, code: error.code }, { status: error.status });
    if (error instanceof AuthRequestError) return NextResponse.json({ error: error.message }, { status: error.status });
    throw error;
  }
}
