import { NextResponse } from "next/server";
import { AuthorizationError, requireApprovedUser } from "@/lib/access";
import { AvatarError, avatarService } from "@/lib/profile/avatar-service";

export const runtime = "nodejs";

function errorResponse(error: unknown) {
  if (error instanceof AuthorizationError) return NextResponse.json({ error: error.code }, { status: error.status, headers: { "Cache-Control": "private, no-store" } });
  if (error instanceof AvatarError) {
    const messages = {
      AVATAR_TOO_LARGE: "Choose an image no larger than 2 MB.",
      AVATAR_WRONG_TYPE: "Choose a JPEG, PNG, or WebP image.",
      AVATAR_TOO_MANY_PIXELS: "Choose an image no larger than 4096 pixels on either side.",
      AVATAR_INVALID: "This image could not be processed.",
      AVATAR_RATE_LIMIT: "Too many profile photo uploads. Try again later.",
    };
    const status = (error as AvatarError & { status?: number }).status ?? 400;
    return NextResponse.json({ error: messages[error.code], code: error.code }, { status, headers: { "Cache-Control": "private, no-store", ...((error as AvatarError & { retryAfter?: number }).retryAfter ? { "Retry-After": String((error as AvatarError & { retryAfter?: number }).retryAfter) } : {}) } });
  }
  throw error;
}

export async function POST(request: Request) {
  try {
    const actor = await requireApprovedUser(request);
    await avatarService.assertUploadLimit(actor.id);
    const contentLength = request.headers.get("content-length");
    if (contentLength && !/^\d+$/.test(contentLength)) return NextResponse.json({ error: "Invalid upload size.", code: "AVATAR_INVALID" }, { status: 400, headers: { "Cache-Control": "private, no-store" } });
    if (contentLength && /^\d+$/.test(contentLength) && Number(contentLength) > 2 * 1024 * 1024 + 128 * 1024) throw new AvatarError("AVATAR_TOO_LARGE");
    let form: FormData;
    try { form = await request.formData(); }
    catch { return NextResponse.json({ error: "Invalid image upload.", code: "AVATAR_INVALID" }, { status: 400, headers: { "Cache-Control": "private, no-store" } }); }
    const values = [...form.entries()];
    if (values.length !== 1 || values[0]?.[0] !== "file" || typeof values[0][1] === "string") return NextResponse.json({ error: "Upload one image in the file field." }, { status: 400, headers: { "Cache-Control": "private, no-store" } });
    const file = values[0][1] as File;
    if (file.size > 2 * 1024 * 1024) throw new AvatarError("AVATAR_TOO_LARGE");
    await avatarService.upload(actor.id, Buffer.from(await file.arrayBuffer()));
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return errorResponse(error); }
}

export async function DELETE(request: Request) {
  try {
    const actor = await requireApprovedUser(request);
    await avatarService.remove(actor.id);
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return errorResponse(error); }
}
