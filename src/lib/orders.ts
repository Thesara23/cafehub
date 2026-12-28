import { createHash, randomUUID } from "node:crypto";
import { Prisma, type OrderStatus, type Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { lockMembership } from "@/lib/access";

const transitions: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ["ACCEPTED"], ACCEPTED: ["PREPARING", "REJECTED"],
  PREPARING: ["READY"], READY: ["COMPLETED"],
  COMPLETED: [], REJECTED: [], CANCELLED: [],
};
const MAX_MINOR = 2_147_483_647;
const currencyPattern = /^[A-Z]{3}$/;

export class DomainError extends Error {
  constructor(public code: string, message: string, public details?: unknown) { super(message); }
}

export type CartLine = { itemId: string; quantity: number; modifiers: string[] };
export type CheckoutPaymentMethod = "CASH_AT_COUNTER" | "ONLINE";
type PricedLine = {
  itemId: string;
  name: string;
  quantity: number;
  unit: number;
  total: number;
  currency: string;
  modifiers: { id: string; name: string; delta: number; currency: string }[];
};
type CartQuote = { cafeId: string; currency: string; lines: PricedLine[]; subtotal: number; total: number; quoteHash: string };
type QuoteClient = Pick<Prisma.TransactionClient, "cafe" | "menuItem">;

const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const canonicalLines = (lines: CartLine[]) => lines.map(line => ({
  itemId: line.itemId,
  quantity: line.quantity,
  modifiers: [...line.modifiers].sort(),
})).sort((a, b) => a.itemId.localeCompare(b.itemId) || a.quantity - b.quantity || a.modifiers.join(",").localeCompare(b.modifiers.join(",")));

async function buildQuote(db: QuoteClient, cafeId: string, lines: CartLine[]): Promise<CartQuote> {
  if (!lines.length) throw new DomainError("EMPTY_CART", "Add an item before checkout.");
  if (lines.length > 30) throw new DomainError("INVALID_CART", "A cart can contain at most 30 lines.");
  const cafe = await db.cafe.findFirst({ where: { id: cafeId, published: true, verified: true, suspendedAt: null }, select: { id: true } });
  if (!cafe) throw new DomainError("CAFE_UNAVAILABLE", "This café is not available.");
  const ids = [...new Set(lines.map(line => line.itemId))];
  const items = await db.menuItem.findMany({ where: { id: { in: ids }, cafeId }, include: { modifierGroups: { include: { options: true } } } });
  const byId = new Map(items.map(item => [item.id, item]));
  const priced: PricedLine[] = [];
  for (const line of lines) {
    const item = byId.get(line.itemId);
    if (!item || !item.available) throw new DomainError("AVAILABILITY_CHANGED", "An item in your cart is no longer available.", { itemId: line.itemId });
    if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 20) throw new DomainError("INVALID_QUANTITY", "Quantity must be between 1 and 20.");
    if (!currencyPattern.test(item.currency)) throw new DomainError("INVALID_CURRENCY", "A menu item has an invalid currency.");
    const options = item.modifierGroups.flatMap(group => group.options);
    const selected = line.modifiers.map(id => options.find(option => option.id === id));
    if (selected.some(option => !option || !option.available) || new Set(line.modifiers).size !== line.modifiers.length) {
      throw new DomainError("AVAILABILITY_CHANGED", "A selected modifier is no longer available.");
    }
    for (const group of item.modifierGroups) {
      const count = selected.filter(option => option?.groupId === group.id).length;
      if (count < group.minSelect || count > group.maxSelect) throw new DomainError("INVALID_MODIFIERS", `Choose the required options for ${item.name}.`);
    }
    const modifiers = selected.map(option => ({ id: option!.id, name: option!.name, delta: option!.priceDeltaMinor, currency: item.currency }));
    const unit = item.priceMinor + modifiers.reduce((sum, option) => sum + option.delta, 0);
    const total = unit * line.quantity;
    if (!Number.isSafeInteger(unit) || unit < 0 || unit > MAX_MINOR || !Number.isSafeInteger(total) || total > MAX_MINOR) {
      throw new DomainError("PRICE_OVERFLOW", "This item total is outside the supported currency range.");
    }
    priced.push({ itemId: item.id, name: item.name, quantity: line.quantity, unit, total, currency: item.currency, modifiers });
  }
  const currencies = new Set(priced.map(line => line.currency));
  if (currencies.size !== 1) throw new DomainError("MIXED_CURRENCY", "A cart cannot contain items in different currencies.");
  const subtotal = priced.reduce((sum, line) => sum + line.total, 0);
  if (!Number.isSafeInteger(subtotal) || subtotal > MAX_MINOR) throw new DomainError("PRICE_OVERFLOW", "The cart total is outside the supported currency range.");
  const currency = priced[0].currency;
  const quoteHash = digest({ cafeId, currency, lines: priced });
  return { cafeId, currency, lines: priced, subtotal, total: subtotal, quoteHash };
}

export async function quoteCart(cafeId: string, lines: CartLine[]) {
  return buildQuote(prisma, cafeId, lines);
}

function quoteDetails(quote: CartQuote) {
  return { total: quote.total, subtotal: quote.subtotal, currency: quote.currency, quoteHash: quote.quoteHash, lines: quote.lines };
}

async function assertPickupOpen(db: Pick<Prisma.TransactionClient, "cafe">, cafeId: string, now: Date) {
  const cafe = await db.cafe.findFirst({
    where: { id: cafeId, published: true, verified: true, suspendedAt: null },
    include: { openingHours: true, closures: { where: { startsAt: { lte: now }, endsAt: { gt: now } }, select: { id: true }, take: 1 } },
  });
  if (!cafe || !cafe.pickupEnabled || !cafe.openingHours.length || cafe.closures.length) {
    throw new DomainError("PICKUP_CLOSED", "This café is not accepting pickup orders right now.");
  }
  let weekday: number;
  let minute: number;
  try {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: cafe.timezone, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
    const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
    weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(values.weekday);
    minute = Number(values.hour) * 60 + Number(values.minute);
  } catch {
    throw new DomainError("PICKUP_CLOSED", "This café's pickup schedule is unavailable.");
  }
  const previousDay = (weekday + 6) % 7;
  const open = cafe.openingHours.some(hour => {
    if (hour.openMinute < hour.closeMinute) return hour.dayOfWeek === weekday && minute >= hour.openMinute && minute < hour.closeMinute;
    return (hour.dayOfWeek === weekday && minute >= hour.openMinute) || (hour.dayOfWeek === previousDay && minute < hour.closeMinute);
  });
  if (!open) throw new DomainError("PICKUP_CLOSED", "This café is outside its pickup hours.");
}

async function assertPaymentAvailable(db: Pick<Prisma.TransactionClient, "cafe">, cafeId: string, method: CheckoutPaymentMethod) {
  if (method === "ONLINE") {
    const code = process.env.PAYMENT_PROVIDER ? "ONLINE_PAYMENT_UNAVAILABLE" : "PAYMENT_PROVIDER_UNAVAILABLE";
    throw new DomainError(code, "Online payment is not available yet. Choose cash at the counter.");
  }
  const cafe = await db.cafe.findUnique({ where: { id: cafeId }, select: { pickupEnabled: true } });
  if (!cafe) throw new DomainError("CAFE_UNAVAILABLE", "This café is not available.");
  if (!cafe.pickupEnabled) throw new DomainError("CASH_AT_COUNTER_UNAVAILABLE", "This café is not accepting cash-at-counter orders right now.");
}

function orderInclude() {
  return { lines: true, events: true, payment: true } as const;
}

function checkReplay(order: { requestFingerprint: string | null }, fingerprint: string) {
  if (order.requestFingerprint !== fingerprint) throw new DomainError("IDEMPOTENCY_CONFLICT", "This idempotency key was already used for a different order.");
}

async function findCartReplay(actorId: string, key: string, cartId: string, revision: number) {
  const byKey = await prisma.order.findUnique({ where: { customerId_idempotencyKey: { customerId: actorId, idempotencyKey: key } }, include: orderInclude() });
  const byRevision = await prisma.order.findUnique({ where: { cartId_cartRevision: { cartId, cartRevision: revision } }, include: orderInclude() });
  if (byKey && byRevision && byKey.id !== byRevision.id) throw new DomainError("IDEMPOTENCY_CONFLICT", "This checkout key and cart revision refer to different orders.");
  return byKey ?? byRevision;
}

async function createOrderRecord(db: Prisma.TransactionClient, input: {
  actorId: string;
  cafeId: string;
  lines: CartLine[];
  key: string;
  fingerprint: string;
  quote: CartQuote;
  paymentMethod: CheckoutPaymentMethod;
  note?: string;
  cartId?: string;
  cartRevision?: number;
}) {
  const autoAccepted = input.paymentMethod === "CASH_AT_COUNTER";
  return db.order.create({
    data: {
      cafeId: input.cafeId,
      customerId: input.actorId,
      cartId: input.cartId,
      cartRevision: input.cartRevision,
      idempotencyKey: input.key,
      requestFingerprint: input.fingerprint,
      status: autoAccepted ? "ACCEPTED" : "PENDING",
      currency: input.quote.currency,
      subtotalMinor: input.quote.subtotal,
      totalMinor: input.quote.total,
      note: input.note ?? "",
      lines: { create: input.quote.lines.map(line => ({
        menuItemId: line.itemId,
        itemName: line.name,
        quantity: line.quantity,
        unitPriceMinor: line.unit,
        lineTotalMinor: line.total,
        currency: line.currency,
        modifiers: line.modifiers as unknown as Prisma.InputJsonValue,
      })) },
      payment: { create: { amountMinor: input.quote.total, currency: input.quote.currency, method: input.paymentMethod === "ONLINE" ? "ONLINE" : "PAY_AT_PICKUP" } },
      events: { create: autoAccepted
        ? [{ actorId: "system", action: "ORDER_AUTO_ACCEPTED", fromStatus: "PENDING", toStatus: "ACCEPTED", note: "auto-accepted" }]
        : [{ actorId: input.actorId, action: "ORDER_PLACED", toStatus: "PENDING" }] },
    },
    include: orderInclude(),
  });
}

async function findDirectReplay(actorId: string, key: string, fingerprint: string) {
  const existing = await prisma.order.findUnique({ where: { customerId_idempotencyKey: { customerId: actorId, idempotencyKey: key } }, include: orderInclude() });
  if (existing) checkReplay(existing, fingerprint);
  return existing;
}

async function resolveDirectRace(actorId: string, key: string, fingerprint: string) {
  const existing = await findDirectReplay(actorId, key, fingerprint);
  if (existing) return existing;
  throw new DomainError("CONFLICT", "Checkout changed during submission. Review your order and try again.");
}

export async function createPickupOrder(actorId: string, input: { cafeId: string; lines: CartLine[]; idempotencyKey: string; expectedQuoteHash: string; paymentMethod?: CheckoutPaymentMethod; note?: string }) {
  if (!input.idempotencyKey || input.idempotencyKey.length > 100) throw new DomainError("INVALID_KEY", "A valid checkout key is required.");
  const paymentMethod = input.paymentMethod ?? "CASH_AT_COUNTER";
  const fingerprint = digest({ cafeId: input.cafeId, lines: canonicalLines(input.lines), paymentMethod, note: input.note ?? "" });
  const existing = await findDirectReplay(actorId, input.idempotencyKey, fingerprint);
  if (existing) return existing;
  const quote = await quoteCart(input.cafeId, input.lines);
  if (quote.quoteHash !== input.expectedQuoteHash) throw new DomainError("PRICE_CHANGED", "Menu prices changed. Review the updated order before placing it.", quoteDetails(quote));
  try {
    return await prisma.$transaction(async tx => {
      const current = await buildQuote(tx, input.cafeId, input.lines);
      if (current.quoteHash !== input.expectedQuoteHash) throw new DomainError("PRICE_CHANGED", "Menu prices changed. Review the updated order before placing it.", quoteDetails(current));
      await assertPaymentAvailable(tx, input.cafeId, paymentMethod);
      await assertPickupOpen(tx, input.cafeId, new Date());
      return createOrderRecord(tx, { actorId, cafeId: input.cafeId, lines: input.lines, key: input.idempotencyKey, fingerprint, quote: current, paymentMethod, note: input.note });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2034"].includes(error.code)) return resolveDirectRace(actorId, input.idempotencyKey, fingerprint);
    throw error;
  }
}

function storedLines(value: Prisma.JsonValue): CartLine[] {
  if (!Array.isArray(value) || value.some(line => !line || typeof line !== "object" || Array.isArray(line))) {
    throw new DomainError("INVALID_CART", "The saved cart is invalid. Update the cart before checkout.");
  }
  const lines = value as unknown as CartLine[];
  if (lines.some(line => typeof line.itemId !== "string" || !Number.isInteger(line.quantity) || !Array.isArray(line.modifiers) || line.modifiers.some(id => typeof id !== "string"))) {
    throw new DomainError("INVALID_CART", "The saved cart is invalid. Update the cart before checkout.");
  }
  return lines;
}

function cartResponse(cart: { id: string; cafeId: string; revision: number; lines: Prisma.JsonValue; checkedOutAt: Date | null }, quote: CartQuote | null) {
  return { cartId: cart.id, cafeId: cart.cafeId, revision: cart.revision, lines: storedLines(cart.lines), checkedOut: cart.checkedOutAt !== null, ...(quote ? quoteDetails(quote) : {}) };
}

export async function saveCart(actorId: string, input: { cafeId: string; lines: CartLine[] }) {
  if (input.lines.length) await quoteCart(input.cafeId, input.lines);
  const linesJson = canonicalLines(input.lines) as unknown as Prisma.InputJsonValue;
  try {
    const cart = await prisma.$transaction(async tx => {
      const current = await tx.cart.findUnique({ where: { userId: actorId } });
      if (!current) return tx.cart.create({ data: { userId: actorId, cafeId: input.cafeId, lines: linesJson } });
      if (current.cafeId === input.cafeId && JSON.stringify(canonicalLines(storedLines(current.lines))) === JSON.stringify(canonicalLines(input.lines))) return current;
      const changed = await tx.cart.updateMany({ where: { id: current.id, revision: current.revision }, data: { cafeId: input.cafeId, lines: linesJson, revision: { increment: 1 }, checkedOutAt: null } });
      if (!changed.count) throw new DomainError("CONFLICT", "The cart changed. Refresh and try again.");
      return tx.cart.findUniqueOrThrow({ where: { id: current.id } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    const quote = input.lines.length ? await quoteCart(cart.cafeId, input.lines) : null;
    return cartResponse(cart, quote);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") throw new DomainError("CONFLICT", "The cart changed. Refresh and try again.");
    throw error;
  }
}

export async function readCart(actorId: string) {
  const cart = await prisma.cart.findUnique({ where: { userId: actorId } });
  if (!cart) return null;
  const lines = storedLines(cart.lines);
  const quote = lines.length && !cart.checkedOutAt ? await quoteCart(cart.cafeId, lines) : null;
  return cartResponse(cart, quote);
}

export async function createOrderFromCart(actorId: string, input: { cartRevision: number; expectedQuoteHash: string; idempotencyKey?: string; paymentMethod?: CheckoutPaymentMethod; note?: string }) {
  if (!Number.isInteger(input.cartRevision) || input.cartRevision < 1 || !/^[a-f0-9]{64}$/.test(input.expectedQuoteHash)) {
    throw new DomainError("INVALID_CHECKOUT", "Review the current cart before placing the order.");
  }
  if (input.idempotencyKey && input.idempotencyKey.length > 100) throw new DomainError("INVALID_KEY", "A valid checkout key is required.");
  const cart = await prisma.cart.findUnique({ where: { userId: actorId } });
  if (!cart) throw new DomainError("CART_NOT_FOUND", "Your saved cart was not found.");
  const lines = storedLines(cart.lines);
  if (!lines.length) throw new DomainError("EMPTY_CART", "Add an item before checkout.");
  const key = input.idempotencyKey || `cart-${cart.id}-${input.cartRevision}`;
  const paymentMethod = input.paymentMethod ?? "CASH_AT_COUNTER";
  const fingerprint = digest({ cartId: cart.id, cartRevision: input.cartRevision, quoteHash: input.expectedQuoteHash, paymentMethod, note: input.note ?? "" });
  const replay = await findCartReplay(actorId, key, cart.id, input.cartRevision);
  if (replay) { checkReplay(replay, fingerprint); return replay; }
  if (cart.revision !== input.cartRevision || cart.checkedOutAt) throw new DomainError("CART_CHANGED", "Your cart changed. Review it before placing the order.");
  const quote = await quoteCart(cart.cafeId, lines);
  if (quote.quoteHash !== input.expectedQuoteHash) throw new DomainError("PRICE_CHANGED", "Menu prices changed. Review the updated order before placing it.", quoteDetails(quote));
  try {
    return await prisma.$transaction(async tx => {
      const current = await tx.cart.findUnique({ where: { id: cart.id } });
      if (!current || current.revision !== input.cartRevision || current.checkedOutAt) throw new DomainError("CART_CHANGED", "Your cart changed. Review it before placing the order.");
      const currentLines = storedLines(current.lines);
      const currentQuote = await buildQuote(tx, current.cafeId, currentLines);
      if (currentQuote.quoteHash !== input.expectedQuoteHash) throw new DomainError("PRICE_CHANGED", "Menu prices changed. Review the updated order before placing it.", quoteDetails(currentQuote));
      await assertPaymentAvailable(tx, current.cafeId, paymentMethod);
      await assertPickupOpen(tx, current.cafeId, new Date());
      const claimed = await tx.cart.updateMany({ where: { id: current.id, revision: input.cartRevision, checkedOutAt: null }, data: { checkedOutAt: new Date() } });
      if (!claimed.count) throw new DomainError("CART_CHANGED", "Your cart changed. Review it before placing the order.");
      return createOrderRecord(tx, { actorId, cafeId: current.cafeId, lines: currentLines, key, fingerprint, quote: currentQuote, paymentMethod, note: input.note, cartId: current.id, cartRevision: current.revision });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof DomainError && error.code === "CART_CHANGED") {
      const existing = await findCartReplay(actorId, key, cart.id, input.cartRevision);
      if (existing) { checkReplay(existing, fingerprint); return existing; }
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2034"].includes(error.code)) {
      const existing = await findCartReplay(actorId, key, cart.id, input.cartRevision);
      if (existing) { checkReplay(existing, fingerprint); return existing; }
      throw new DomainError("CONFLICT", "Checkout changed during submission. Review your cart and try again.");
    }
    throw error;
  }
}

export async function transitionOrder(actorId: string, orderId: string, next: OrderStatus, expectedStatus: OrderStatus, roles: Role[], note = "") {
  try {
    return await prisma.$transaction(async tx => {
      const order = await tx.order.findUnique({ where: { id: orderId } });
      if (!order) throw new DomainError("NOT_FOUND", "Order not found.");
      await lockMembership(tx, actorId, order.cafeId, next === "COMPLETED" ? ["OWNER"] : roles.filter(role => role === "OWNER" || role === "KITCHEN" || role === "MANAGER"));
      if (order.status !== expectedStatus) throw new DomainError("CONFLICT", "The order changed. Refresh and try again.");
      if (next === "REJECTED") throw new DomainError("REJECTION_DETAILS_REQUIRED", "Reject the order with a reason code.");
      if (!transitions[order.status].includes(next)) throw new DomainError("INVALID_TRANSITION", `Cannot move an order from ${order.status} to ${next}.`);
      if (next === "COMPLETED" && order.paymentStatus !== "SETTLED") throw new DomainError("SETTLEMENT_REQUIRED", "Record payment at pickup before completing handoff.");
      const updated = await tx.order.updateMany({ where: { id: orderId, status: expectedStatus }, data: { status: next } });
      if (!updated.count) throw new DomainError("CONFLICT", "Another staff member updated this order. Refresh and try again.");
      if (next === "COMPLETED" && !await tx.receipt.findUnique({ where: { orderId }, select: { id: true } })) {
        const snapshot = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { lines: true, customer: { select: { name: true } } } });
        await tx.receipt.create({ data: {
          orderId,
          receiptNumber: `CH-${randomUUID().toUpperCase()}`,
          cafeId: order.cafeId,
          subtotalMinor: order.subtotalMinor,
          totalMinor: order.totalMinor,
          currency: order.currency,
          paymentMethod: order.paymentMethod,
          itemsSnapshot: snapshot.lines.map(line => ({ itemName: line.itemName, quantity: line.quantity, unitPriceMinor: line.unitPriceMinor, lineTotalMinor: line.lineTotalMinor, currency: line.currency, modifiers: line.modifiers })) as Prisma.InputJsonValue,
          customerName: snapshot.customer.name,
        } });
      }
      await tx.orderEvent.create({ data: { orderId, actorId, fromStatus: order.status, toStatus: next, action: "STATUS_CHANGED", note } });
      return tx.order.findUniqueOrThrow({ where: { id: orderId }, include: orderInclude() });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") throw new DomainError("CONFLICT", "Another staff member updated this order. Refresh and try again.");
    throw error;
  }
}

export type OrderRejectionCode = "OUT_OF_ITEM" | "CAFE_CLOSED" | "OTHER";
export type OrderRejectionInput = { reasonCode: OrderRejectionCode; itemIds?: string[]; note?: string; markUnavailable?: boolean };

export async function rejectOrder(actorId: string, orderId: string, input: OrderRejectionInput, platformOverride = false) {
  const note = input.note?.trim() || null;
  const itemIds = input.itemIds ?? [];
  const uniqueItemIds = [...new Set(itemIds)];
  if (input.reasonCode === "OUT_OF_ITEM" && (!uniqueItemIds.length || uniqueItemIds.length !== itemIds.length)) {
    throw new DomainError("INVALID_REJECTION", "Select at least one unique unavailable item.");
  }
  if (input.reasonCode === "OTHER" && (!note || note.length < 10)) {
    throw new DomainError("INVALID_REJECTION", "Enter a reason of at least 10 characters.");
  }
  if ((note?.length ?? 0) > 200 || (input.reasonCode !== "OUT_OF_ITEM" && itemIds.length) || (input.markUnavailable && input.reasonCode !== "OUT_OF_ITEM")) {
    throw new DomainError("INVALID_REJECTION", "The rejection details are invalid.");
  }

  try {
    return await prisma.$transaction(async tx => {
      const order = await tx.order.findUnique({ where: { id: orderId }, include: { lines: { select: { menuItemId: true } } } });
      if (!order) throw new DomainError("NOT_FOUND", "Order not found.");
      if (!platformOverride) await lockMembership(tx, actorId, order.cafeId, ["OWNER", "MANAGER"]);
      if (order.status !== "ACCEPTED" || !transitions[order.status].includes("REJECTED")) {
        throw new DomainError("INVALID_TRANSITION", "Only accepted orders can be rejected.");
      }
      if (input.reasonCode === "OUT_OF_ITEM") {
        const orderItemIds = new Set(order.lines.map(line => line.menuItemId).filter((value): value is string => value !== null));
        if (uniqueItemIds.some(id => !orderItemIds.has(id))) throw new DomainError("INVALID_REJECTION", "Select an item from this order.");
      }
      const changed = await tx.order.updateMany({
        where: { id: orderId, status: "ACCEPTED" },
        data: { status: "REJECTED", rejectionCode: input.reasonCode, rejectionNote: note, rejectedById: actorId, rejectedAt: new Date() },
      });
      if (!changed.count) throw new DomainError("CONFLICT", "The order changed. Refresh and try again.");
      if (input.markUnavailable && uniqueItemIds.length) {
        const updated = await tx.menuItem.updateMany({ where: { id: { in: uniqueItemIds }, cafeId: order.cafeId }, data: { available: false } });
        if (updated.count !== uniqueItemIds.length) throw new DomainError("INVALID_REJECTION", "An unavailable item no longer exists.");
      }
      const details = { reasonCode: input.reasonCode, note, itemIds: uniqueItemIds, markUnavailable: input.markUnavailable === true, platformOverride };
      await tx.orderEvent.create({ data: { orderId, actorId, fromStatus: "ACCEPTED", toStatus: "REJECTED", action: "ORDER_REJECTED", note: note ?? input.reasonCode } });
      await tx.auditLog.create({
        data: {
          actorId,
          action: platformOverride ? "ORDER_REJECTION_OVERRIDE" : "ORDER_REJECTED",
          targetType: "Order",
          targetId: orderId,
          reason: note ?? input.reasonCode,
          details: details as Prisma.InputJsonValue,
        },
      });
      return tx.order.findUniqueOrThrow({ where: { id: orderId }, include: orderInclude() });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      throw new DomainError("CONFLICT", "The order changed. Refresh and try again.");
    }
    throw error;
  }
}

export async function cancelPendingOrder(actorId: string, orderId: string) {
  try {
    return await prisma.$transaction(async tx => {
      const changed = await tx.order.updateMany({ where: { id: orderId, customerId: actorId, status: "PENDING" }, data: { status: "CANCELLED" } });
      if (!changed.count) throw new DomainError("CANNOT_CANCEL", "Only your pending orders can be cancelled.");
      await tx.orderEvent.create({ data: { orderId, actorId, fromStatus: "PENDING", toStatus: "CANCELLED", action: "CUSTOMER_CANCELLED" } });
      return tx.order.findUniqueOrThrow({ where: { id: orderId }, include: orderInclude() });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") throw new DomainError("CONFLICT", "The order changed while you were cancelling it. Refresh and try again.");
    throw error;
  }
}

export async function settleOrder(actorId: string, orderId: string) {
  try {
    return await prisma.$transaction(async tx => {
      const order = await tx.order.findUnique({ where: { id: orderId }, include: { payment: true } });
      if (!order) throw new DomainError("NOT_FOUND", "Order not found.");
      await lockMembership(tx, actorId, order.cafeId, ["OWNER"]);
      if (order.paymentStatus === "SETTLED" && order.payment) return tx.order.findUniqueOrThrow({ where: { id: orderId }, include: orderInclude() });
      if (order.paymentMethod !== "PAY_AT_PICKUP") throw new DomainError("INVALID_PAYMENT", "This order cannot be settled at pickup.");
      if (order.status !== "READY") throw new DomainError("INVALID_PAYMENT", "Record payment when the order is ready for pickup.");
      const changed = await tx.order.updateMany({ where: { id: orderId, paymentStatus: "UNPAID", status: "READY" }, data: { paymentStatus: "SETTLED" } });
      if (!changed.count) throw new DomainError("CONFLICT", "Payment was already recorded.");
      const settledAt = new Date();
      await tx.payment.upsert({
        where: { orderId },
        create: { orderId, amountMinor: order.totalMinor, currency: order.currency, method: order.paymentMethod, status: "SETTLED", settledById: actorId, settledAt },
        update: { status: "SETTLED", settledById: actorId, settledAt },
      });
      await tx.orderEvent.create({ data: { orderId, actorId, action: "PAYMENT_SETTLED" } });
      return tx.order.findUniqueOrThrow({ where: { id: orderId }, include: orderInclude() });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      const latest = await prisma.order.findUnique({ where: { id: orderId }, include: orderInclude() });
      if (latest?.paymentStatus === "SETTLED" && latest.payment) return latest;
      throw new DomainError("CONFLICT", "Another staff member recorded payment. Refresh and try again.");
    }
    throw error;
  }
}
