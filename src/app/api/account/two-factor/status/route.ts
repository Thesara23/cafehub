import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { identityExtrasService } from "@/lib/identity/extras-service";

export async function GET(request: Request) {
  const user = await currentUser(request);
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  return NextResponse.json({ enabled: await identityExtrasService.twoFactorEnabled(user.id) }, { headers: { "Cache-Control": "no-store" } });
}
