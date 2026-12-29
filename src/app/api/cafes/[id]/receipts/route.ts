import { NextResponse } from "next/server";
import { AuthorizationError, authorizationGuard } from "@/lib/access";
import { listCafeReceipts } from "@/lib/receipts";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    await authorizationGuard(request, "cafe.receipts.read", id);
    return NextResponse.json(await listCafeReceipts(id));
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.code }, { status: error.status });
    throw error;
  }
}
