import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { AuthRequestError, limitAuth } from "@/lib/auth-request";
import { identityExtrasService } from "@/lib/identity/extras-service";
const message = "If this account can be deleted, confirmation instructions will be sent.";
export async function POST(request: Request) {
  try {
    const user = await currentUser(request);
    if (!user) return NextResponse.json({ message }, { status: 200 });
    await limitAuth(request, user.email);
    await identityExtrasService.requestAccountDeletion(user);
    return NextResponse.json({ message }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AuthRequestError) return NextResponse.json({ message }, { status: 200, headers: { "Cache-Control": "no-store" } });
    return NextResponse.json({ message }, { status: 200, headers: { "Cache-Control": "no-store" } });
  }
}
