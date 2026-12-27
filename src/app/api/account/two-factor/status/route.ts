import { NextResponse } from "next/server";
import { AuthorizationError, requireApprovedUser } from "@/lib/access";
import { identityExtrasService } from "@/lib/identity/extras-service";

export async function GET(request: Request) {
  try { const user = await requireApprovedUser(request); return NextResponse.json({ enabled: await identityExtrasService.twoFactorEnabled(user.id) }, { headers: { "Cache-Control": "no-store" } }); }
  catch (error) { if (error instanceof AuthorizationError) return NextResponse.json({ error: error.code, code: error.code }, { status: error.status }); throw error; }
}
