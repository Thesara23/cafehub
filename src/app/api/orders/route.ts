import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthorizationError, requireRequestedRole } from "@/lib/access";
import { createOrderFromCart, DomainError, quoteCart, readCart, saveCart } from "@/lib/orders";

const line = z.object({ itemId: z.string().min(1), quantity: z.number().int().min(1).max(20), modifiers: z.array(z.string()).max(20) });
const cartInput = z.object({ action: z.literal("cart"), cafeId: z.string().min(1), lines: z.array(line).max(30) });
const quoteInput = z.object({ action: z.literal("quote"), cafeId: z.string().min(1), lines: z.array(line).min(1).max(30) });
const checkoutInput = z.object({ action: z.literal("create"), cartRevision: z.number().int().positive(), quoteHash: z.string().regex(/^[a-f0-9]{64}$/), paymentMethod: z.enum(["CASH_AT_COUNTER", "ONLINE"]).optional(), idempotencyKey: z.string().max(100).optional(), note: z.string().max(500).optional() });
const schema = z.discriminatedUnion("action", [cartInput, quoteInput, checkoutInput]);
const conflictCodes = new Set(["PRICE_CHANGED", "AVAILABILITY_CHANGED", "CONFLICT", "IDEMPOTENCY_CONFLICT", "CART_CHANGED", "PICKUP_CLOSED"]);
const unavailablePaymentCodes = new Set(["PAYMENT_PROVIDER_UNAVAILABLE", "ONLINE_PAYMENT_UNAVAILABLE", "CASH_AT_COUNTER_UNAVAILABLE"]);

export async function GET(request: Request) {
  let user;
  try { user = await requireRequestedRole(request, "CUSTOMER"); }
  catch (error) { if (error instanceof AuthorizationError) return NextResponse.json({ error: error.code, code: error.code }, { status: error.status }); throw error; }
  try {
    return NextResponse.json({ cart: await readCart(user.id) });
  } catch (error) {
    if (error instanceof DomainError) return NextResponse.json({ error: error.message, code: error.code, details: error.details }, { status: conflictCodes.has(error.code) ? 409 : 400 });
    throw error;
  }
}

export async function POST(request: Request) {
  let user;
  try { user = await requireRequestedRole(request, "CUSTOMER"); }
  catch (error) { if (error instanceof AuthorizationError) return NextResponse.json({ error: error.code, code: error.code }, { status: error.status }); throw error; }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Order details are invalid." }, { status: 400 });
  try {
    if (parsed.data.action === "quote") return NextResponse.json(await quoteCart(parsed.data.cafeId, parsed.data.lines));
    if (parsed.data.action === "cart") return NextResponse.json(await saveCart(user.id, parsed.data));
    const headerKey = request.headers.get("idempotency-key") ?? undefined;
    const order = await createOrderFromCart(user.id, {
      cartRevision: parsed.data.cartRevision,
      expectedQuoteHash: parsed.data.quoteHash,
      paymentMethod: parsed.data.paymentMethod,
      idempotencyKey: headerKey ?? parsed.data.idempotencyKey,
      note: parsed.data.note,
    });
    return NextResponse.json({ id: order.id, status: order.status }, { status: 201 });
  } catch (error) {
    if (error instanceof DomainError) return NextResponse.json({ error: error.message, code: error.code, details: error.details }, { status: unavailablePaymentCodes.has(error.code) ? 503 : conflictCodes.has(error.code) ? 409 : 400 });
    throw error;
  }
}
