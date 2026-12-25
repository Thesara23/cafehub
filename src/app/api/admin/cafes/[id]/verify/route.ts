import { NextResponse } from "next/server";
import { z } from "zod";
import { authorizationGuard, AuthorizationError } from "@/lib/access";
import { prisma } from "@/lib/prisma";

const schema = z.object({ verified: z.boolean() });
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  let actor;
  try { ({ actor } = await authorizationGuard(req, "platform.admin")); }
  catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: "Platform admin access required." }, { status: error.status });
    throw error;
  }
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Verification action is invalid." }, { status: 400 });
  const { id } = await params;
  const cafe = await prisma.cafe.findUnique({ where: { id }, select: { id: true, verified: true } });
  if (!cafe) return NextResponse.json({ error: "Café not found." }, { status: 404 });
  if (cafe.verified === parsed.data.verified) return NextResponse.json({ ok: true });
  try {
    await prisma.$transaction(async tx => {
      const changed = await tx.cafe.updateMany({ where: { id, verified: cafe.verified }, data: { verified: parsed.data.verified } });
      if (!changed.count) throw new Error("VERIFICATION_CONFLICT");
      await tx.cafeAuditLog.create({ data: { actorId: actor.id, cafeId: id, action: parsed.data.verified ? "CAFE_VERIFIED" : "CAFE_VERIFICATION_REVOKED", resourceType: "Cafe", resourceId: id, details: { before: cafe.verified, after: parsed.data.verified } } });
    }, { isolationLevel: "Serializable" });
  } catch (error) {
    if (error instanceof Error && error.message === "VERIFICATION_CONFLICT") return NextResponse.json({ error: "Verification changed; refresh and try again." }, { status: 409 });
    throw error;
  }
  return NextResponse.json({ ok: true });
}
