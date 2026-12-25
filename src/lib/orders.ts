import { Prisma, type OrderStatus, type Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { lockMembership } from "@/lib/access";

const transitions: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ["ACCEPTED", "REJECTED"], ACCEPTED: ["PREPARING"],
  PREPARING: ["READY"], READY: ["COMPLETED"],
  COMPLETED: [], REJECTED: [], CANCELLED: [],
};
export class DomainError extends Error { constructor(public code: string, message: string, public details?: unknown) { super(message); } }
type CartLine = { itemId: string; quantity: number; modifiers: string[] };

export async function quoteCart(cafeId: string, lines: CartLine[]) {
  if (!lines.length) throw new DomainError("EMPTY_CART", "Add an item before checkout.");
  const cafe = await prisma.cafe.findFirst({ where: { id: cafeId, published: true, verified: true } });
  if (!cafe) throw new DomainError("CAFE_UNAVAILABLE", "This café is not available.");
  const ids = [...new Set(lines.map(l => l.itemId))];
  const items = await prisma.menuItem.findMany({ where: { id: { in: ids }, cafeId }, include: { modifierGroups: { include: { options: true } } } });
  const byId = new Map(items.map(item => [item.id, item]));
  const priced = [] as { itemId: string; name: string; quantity: number; unit: number; total: number; modifiers: { id: string; name: string; delta: number }[] }[];
  for (const line of lines) {
    const item = byId.get(line.itemId);
    if (!item || !item.available) throw new DomainError("AVAILABILITY_CHANGED", "An item in your cart is no longer available.", { itemId: line.itemId });
    if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 20) throw new DomainError("INVALID_QUANTITY", "Quantity must be between 1 and 20.");
    const opts = item.modifierGroups.flatMap(g => g.options);
    const selected = line.modifiers.map(id => opts.find(o => o.id === id));
    if (selected.some(o => !o || !o.available) || new Set(line.modifiers).size !== line.modifiers.length) throw new DomainError("AVAILABILITY_CHANGED", "A selected modifier is no longer available.");
    for (const group of item.modifierGroups) {
      const count = selected.filter(o => o?.groupId === group.id).length;
      if (count < group.minSelect || count > group.maxSelect) throw new DomainError("INVALID_MODIFIERS", `Choose the required options for ${item.name}.`);
    }
    const modifiers = selected.map(o => ({ id: o!.id, name: o!.name, delta: o!.priceDeltaMinor }));
    const unit = item.priceMinor + modifiers.reduce((sum, o) => sum + o.delta, 0);
    if (!Number.isSafeInteger(unit) || unit < 0) throw new DomainError("INVALID_PRICE", "This menu item has an invalid price.");
    priced.push({ itemId: item.id, name: item.name, quantity: line.quantity, unit, total: unit * line.quantity, modifiers });
  }
  const subtotal = priced.reduce((sum, line) => sum + line.total, 0);
  return { cafe, lines: priced, subtotal, total: subtotal };
}

export async function createPickupOrder(actorId: string, input: { cafeId: string; lines: CartLine[]; idempotencyKey: string; expectedTotal: number; note?: string }) {
  if (!input.idempotencyKey || input.idempotencyKey.length > 100) throw new DomainError("INVALID_KEY", "A valid checkout key is required.");
  const existing = await prisma.order.findUnique({ where: { customerId_idempotencyKey: { customerId: actorId, idempotencyKey: input.idempotencyKey } }, include: { lines: true } });
  if (existing) return existing;
  const quote = await quoteCart(input.cafeId, input.lines);
  if (quote.total !== input.expectedTotal) throw new DomainError("PRICE_CHANGED", "Prices changed. Review your updated order before placing it.", { total: quote.total, lines: quote.lines.map(({ itemId, name, unit, quantity }) => ({ itemId, name, unit, quantity })) });
  try {
    return await prisma.$transaction(async tx => {
      // Re-read and compare prices inside the write transaction to reduce checkout races.
      const currentCafe = await tx.cafe.findFirst({ where: { id: input.cafeId, published: true, verified: true } });
      const fresh = await tx.menuItem.findMany({ where: { id: { in: [...new Set(quote.lines.map(l => l.itemId))] }, cafeId: input.cafeId, available: true }, include: { modifierGroups: { include: { options: true } } } });
      const changed = !currentCafe || fresh.length !== new Set(quote.lines.map(l => l.itemId)).size || quote.lines.some(line => {
        const item = fresh.find(i => i.id === line.itemId);
        if (!item || item.priceMinor + line.modifiers.reduce((sum, m) => sum + m.delta, 0) !== line.unit) return true;
        const chosen = line.modifiers.map(m => item.modifierGroups.flatMap(g => g.options).find(o => o.id === m.id));
        if (chosen.some(o => !o || !o.available || o.priceDeltaMinor !== line.modifiers.find(m => m.id === o!.id)?.delta || o.name !== line.modifiers.find(m => m.id === o!.id)?.name)) return true;
        return item.modifierGroups.some(group => {
          const count = chosen.filter(o => o?.groupId === group.id).length;
          return count < group.minSelect || count > group.maxSelect;
        });
      });
      if (changed) throw new DomainError("AVAILABILITY_CHANGED", "Menu availability or price changed. Review your order.");
      return tx.order.create({ data: {
        cafeId: input.cafeId, customerId: actorId, idempotencyKey: input.idempotencyKey,
        subtotalMinor: quote.subtotal, totalMinor: quote.total, note: input.note ?? "",
        lines: { create: quote.lines.map(l => ({ menuItemId: l.itemId, itemName: l.name, quantity: l.quantity, unitPriceMinor: l.unit, lineTotalMinor: l.total, modifiers: l.modifiers as unknown as Prisma.InputJsonValue })) },
        events: { create: { actorId, action: "ORDER_PLACED", toStatus: "PENDING" } },
      }, include: { lines: true, events: true } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2034"].includes(e.code)) {
      const prior = await prisma.order.findUnique({ where: { customerId_idempotencyKey: { customerId: actorId, idempotencyKey: input.idempotencyKey } }, include: { lines: true } });
      if (prior) return prior;
      if (e.code === "P2002") throw e;
      throw new DomainError("CONFLICT", "Checkout changed during submission. Review your order and try again.");
    }
    throw e;
  }
}

export async function transitionOrder(actorId: string, orderId: string, next: OrderStatus, roles: Role[], note = "") {
  try { return await prisma.$transaction(async tx => {
    const order = await tx.order.findUnique({ where: { id: orderId } });
    if (!order) throw new DomainError("NOT_FOUND", "Order not found.");
    await lockMembership(tx, actorId, order.cafeId, next === "COMPLETED" ? ["OWNER"] : roles.filter(role => role === "OWNER" || role === "KITCHEN" || role === "MANAGER"));
    if (!transitions[order.status].includes(next)) throw new DomainError("INVALID_TRANSITION", `Cannot move an order from ${order.status} to ${next}.`);
    if (next === "COMPLETED" && order.paymentStatus !== "SETTLED") throw new DomainError("SETTLEMENT_REQUIRED", "Record payment at pickup before completing handoff.");
    const updated = await tx.order.updateMany({ where: { id: orderId, status: order.status }, data: { status: next } });
    if (!updated.count) throw new DomainError("CONFLICT", "Another staff member updated this order. Refresh and try again.");
    await tx.orderEvent.create({ data: { orderId, actorId, fromStatus: order.status, toStatus: next, action: "STATUS_CHANGED", note } });
    return tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { lines: true, events: true } });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }); }
  catch (e) { if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2034") throw new DomainError("CONFLICT", "Another staff member updated this order. Refresh and try again."); throw e; }
}

export async function cancelPendingOrder(actorId: string, orderId: string) {
  try { return await prisma.$transaction(async tx => {
    const changed = await tx.order.updateMany({ where: { id: orderId, customerId: actorId, status: "PENDING" }, data: { status: "CANCELLED" } });
    if (!changed.count) throw new DomainError("CANNOT_CANCEL", "Only your pending orders can be cancelled.");
    await tx.orderEvent.create({ data: { orderId, actorId, fromStatus: "PENDING", toStatus: "CANCELLED", action: "CUSTOMER_CANCELLED" } });
    return tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { lines: true, events: true } });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }); }
  catch (e) { if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2034") throw new DomainError("CONFLICT", "The order changed while you were cancelling it. Refresh and try again."); throw e; }
}

export async function settleOrder(actorId: string, orderId: string) {
  try { return await prisma.$transaction(async tx => {
    const order = await tx.order.findUnique({ where: { id: orderId } });
    if (!order) throw new DomainError("NOT_FOUND", "Order not found.");
    await lockMembership(tx, actorId, order.cafeId, ["OWNER"]);
    if (order.paymentStatus !== "UNPAID" || order.paymentMethod !== "PAY_AT_PICKUP") throw new DomainError("INVALID_PAYMENT", "This order cannot be settled at pickup.");
    if (order.status !== "READY") throw new DomainError("INVALID_PAYMENT", "Record payment when the order is ready for pickup.");
    const changed = await tx.order.updateMany({ where: { id: orderId, paymentStatus: "UNPAID", status: "READY" }, data: { paymentStatus: "SETTLED" } });
    if (!changed.count) throw new DomainError("CONFLICT", "Payment was already recorded.");
    await tx.orderEvent.create({ data: { orderId, actorId, action: "PAYMENT_SETTLED" } });
    return tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { lines: true } });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }); }
  catch (e) { if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2034") throw new DomainError("CONFLICT", "Another staff member recorded payment. Refresh and try again."); throw e; }
}
