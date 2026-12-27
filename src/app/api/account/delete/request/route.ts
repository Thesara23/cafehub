import { NextResponse } from "next/server";
import { AuthorizationError, requireApprovedUser } from "@/lib/access";
import { AuthRequestError, limitAuth } from "@/lib/auth-request";
import { identityExtrasService } from "@/lib/identity/extras-service";
const message = "If this account can be deleted, confirmation instructions will be sent.";
export async function POST(request: Request) {
  try {
    let user;
    try { user = await requireApprovedUser(request); }
    catch (error) {
      if (error instanceof AuthorizationError && (error.code === "APPROVAL_PENDING" || error.code === "APPROVAL_REJECTED")) return NextResponse.json({ error: error.code, code: error.code }, { status: 403 });
      return NextResponse.json({ message }, { status: 200 });
    }
    await limitAuth(request, user.email);
    await identityExtrasService.requestAccountDeletion(user);
    return NextResponse.json({ message }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AuthRequestError) return NextResponse.json({ message }, { status: 200, headers: { "Cache-Control": "no-store" } });
    return NextResponse.json({ message }, { status: 200, headers: { "Cache-Control": "no-store" } });
  }
}
