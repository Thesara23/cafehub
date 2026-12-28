import { NextResponse } from "next/server";
import { AuthorizationError, requireApprovedUser } from "@/lib/access";
import { ReceiptError, readReceipt } from "@/lib/receipts";

export async function GET(request: Request, { params }: { params: Promise<{ orderId: string }> }) {
  let actor;
  try { actor = await requireApprovedUser(request); }
  catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.code }, { status: error.status === 401 ? 401 : 404 });
    throw error;
  }

  try {
    const { orderId } = await params;
    const reason = new URL(request.url).searchParams.get("reason") ?? "";
    return NextResponse.json(await readReceipt(request, actor, orderId, reason));
  } catch (error) {
    if (error instanceof ReceiptError) return NextResponse.json({ error: error.message }, { status: error.status });
    throw error;
  }
}
