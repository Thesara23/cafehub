import { NextResponse } from "next/server";
import { AuthorizationError, requireApprovedUser } from "@/lib/access";
import { avatarService } from "@/lib/profile/avatar-service";

export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireApprovedUser(request);
    const { id } = await context.params;
    if (actor.id !== id) return new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
    const avatar = await avatarService.get(id);
    if (!avatar) return new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
    return new Response(new Uint8Array(avatar.contents), { status: 200, headers: { "Content-Type": avatar.mimeType, "Content-Length": String(avatar.contents.length), "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.code }, { status: error.status, headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
    throw error;
  }
}
