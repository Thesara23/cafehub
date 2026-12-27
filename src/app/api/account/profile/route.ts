import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthorizationError, requireApprovedUser } from "@/lib/access";
import { AuthRequestError, limitAuth, readAuthBody } from "@/lib/auth-request";
import { ProfileInputError, profileService } from "@/lib/profile/service";

const schema = z.object({ displayName: z.string().trim().min(1).max(60) }).strict();

export async function GET(request: Request) {
  try {
    const actor = await requireApprovedUser(request);
    await limitAuth(request, actor.email);
    const profile = await profileService.getProfile(actor.id);
    if (!profile) return NextResponse.json({ error: "Profile not found." }, { status: 404 });
    return NextResponse.json(profile, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.code, code: error.code }, { status: error.status });
    if (error instanceof AuthRequestError) return NextResponse.json({ error: error.message }, { status: error.status });
    throw error;
  }
}

export async function PATCH(request: Request) {
  try {
    const actor = await requireApprovedUser(request);
    await limitAuth(request, actor.email);
    const parsed = schema.safeParse(await readAuthBody(request));
    if (!parsed.success) return NextResponse.json({ error: "Only a display name from 1 to 60 characters is accepted." }, { status: 400 });
    return NextResponse.json(await profileService.updateDisplayName(actor.id, parsed.data.displayName), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.code, code: error.code }, { status: error.status });
    if (error instanceof AuthRequestError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof ProfileInputError) return NextResponse.json({ error: "Enter a display name from 1 to 60 characters." }, { status: 400 });
    throw error;
  }
}
