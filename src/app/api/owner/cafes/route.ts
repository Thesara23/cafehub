import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthorizationError, requireApprovedUser } from "@/lib/access";
import { OwnerCafeError, ownerCafeService } from "@/lib/account-approval/owner-cafe-service";

const schema = z.object({ slug: z.string().min(1).max(80), name: z.string().min(1).max(120), address: z.string().min(1).max(250), city: z.string().min(1).max(100) }).strict();

export async function POST(request: Request) {
  try {
    const actor = await requireApprovedUser(request);
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Enter valid café details." }, { status: 400 });
    return NextResponse.json(await ownerCafeService.create(actor.id, parsed.data), { status: 201 });
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.code, code: error.code }, { status: error.status });
    if (error instanceof OwnerCafeError) return NextResponse.json({ error: error.code }, { status: error.code === "SLUG_TAKEN" ? 409 : error.code === "OWNER_APPROVAL_REQUIRED" ? 403 : 400 });
    throw error;
  }
}
