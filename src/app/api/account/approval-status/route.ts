import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { AuthRequestError, limitAuth } from "@/lib/auth-request";
import { accountApprovalService } from "@/lib/account-approval/service";

export async function GET(request: Request) {
  try {
    const user = await currentUser(request);
    if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    await limitAuth(request, user.email);
    const status = await accountApprovalService.status(user.id);
    if (!status) return NextResponse.json({ error: "Account not found." }, { status: 404 });
    return NextResponse.json(status, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AuthRequestError) return NextResponse.json({ error: error.message }, { status: error.status });
    throw error;
  }
}
