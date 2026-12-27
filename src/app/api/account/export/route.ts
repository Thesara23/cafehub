import { NextResponse } from "next/server";
import { AuthorizationError, requireApprovedUser } from "@/lib/access";
import { AuthRequestError, limitAuth } from "@/lib/auth-request";
import { IdentityExtrasError, identityExtrasService } from "@/lib/identity/extras-service";
export async function GET(request: Request) {
  try {
    const user = await requireApprovedUser(request);
    await limitAuth(request, user.email);
    const data = await identityExtrasService.exportOwnData(user.id);
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store", "Content-Disposition": 'attachment; filename="cafehub-data-export.json"' } });
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.code, code: error.code }, { status: error.status });
    if (error instanceof AuthRequestError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof IdentityExtrasError && error.code === "EXPORT_LIMIT") return NextResponse.json({ error: "A data export is available once every 24 hours." }, { status: 429, headers: { "Retry-After": String(24 * 60 * 60) } });
    throw error;
  }
}
