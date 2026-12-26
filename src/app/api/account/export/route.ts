import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { AuthRequestError, limitAuth } from "@/lib/auth-request";
import { IdentityExtrasError, identityExtrasService } from "@/lib/identity/extras-service";
export async function GET(request: Request) {
  try {
    const user = await currentUser(request);
    if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    await limitAuth(request, user.email);
    const data = await identityExtrasService.exportOwnData(user.id);
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store", "Content-Disposition": 'attachment; filename="cafehub-data-export.json"' } });
  } catch (error) {
    if (error instanceof AuthRequestError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof IdentityExtrasError && error.code === "EXPORT_LIMIT") return NextResponse.json({ error: "A data export is available once every 24 hours." }, { status: 429, headers: { "Retry-After": String(24 * 60 * 60) } });
    throw error;
  }
}
