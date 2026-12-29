import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { PlatformPermissionCode, PrismaClient, Role } from "@prisma/client";
import { GET as ordersGet, POST as ordersPost } from "@/app/api/orders/route";
import { GET as catalogMenuGet } from "@/app/api/catalog/[slug]/menu/route";
import { GET as receiptGet } from "@/app/api/receipts/[orderId]/route";
import { GET as cafeReceiptsGet } from "@/app/api/cafes/[id]/receipts/route";
import { PATCH as orderPatch } from "@/app/api/orders/[id]/route";
import { createSessionToken } from "@/lib/auth";
import { requireTestDatabase } from "@/lib/environment";

requireTestDatabase();
const db = new PrismaClient();
let customerId: string;
let customerToken: string;
let ownerToken: string;
let cafeId: string;
let cafeSlug: string;
let itemA: string;
let itemB: string;
const currentStatuses = ["PENDING", "ACCEPTED", "PREPARING", "READY", "COMPLETED", "REJECTED", "CANCELLED"] as const;
const apiNextStatuses = ["ACCEPTED", "PREPARING", "READY", "COMPLETED"] as const;
const allowedTransitions: Record<(typeof currentStatuses)[number], string[]> = {
  PENDING: ["ACCEPTED"], ACCEPTED: ["PREPARING"], PREPARING: ["READY"], READY: ["COMPLETED"],
  COMPLETED: [], REJECTED: [], CANCELLED: [],
};
const invalidTransitions = currentStatuses.flatMap(current => apiNextStatuses.filter(next => !allowedTransitions[current].includes(next)).map(next => [current, next] as const));

async function postOrder(token: string, body: unknown, headers: Record<string, string> = {}) {
  return ordersPost(new Request("http://cafehub.test/api/orders", {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  }));
}

async function saveCart(token: string, lines: { itemId: string; quantity: number; modifiers: string[] }[]) {
  const response = await postOrder(token, { action: "cart", cafeId, lines });
  return { response, cart: await response.json() as { cartId?: string; cafeId?: string; revision?: number; lines?: unknown[]; checkedOut?: boolean; quoteHash?: string; currency?: string; total?: number } };
}

async function checkout(token: string, cart: { revision?: number; quoteHash?: string }, key?: string, extra: Record<string, unknown> = {}) {
  return postOrder(token, { action: "create", cartRevision: cart.revision, quoteHash: cart.quoteHash, ...extra }, key ? { "Idempotency-Key": key } : {});
}

async function createOrder(token: string, lines = [{ itemId: itemA, quantity: 1, modifiers: [] }], key?: string) {
  const saved = await saveCart(token, lines);
  expect(saved.response.status).toBe(200);
  return checkout(token, saved.cart, key);
}

async function patchOrder(token: string, id: string, body: unknown) {
  return orderPatch(new Request(`http://cafehub.test/api/orders/${id}`, {
    method: "PATCH",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  }), { params: Promise.resolve({ id }) });
}

async function getReceipt(token: string, orderId: string, reason?: string) {
  const query = reason ? `?reason=${encodeURIComponent(reason)}` : "";
  return receiptGet(new Request(`http://cafehub.test/api/receipts/${orderId}${query}`, { headers: { authorization: `Bearer ${token}` } }), { params: Promise.resolve({ orderId }) });
}

async function getCafeReceipts(token: string, requestedCafeId = cafeId) {
  return cafeReceiptsGet(new Request(`http://cafehub.test/api/cafes/${requestedCafeId}/receipts`, { headers: { authorization: `Bearer ${token}` } }), { params: Promise.resolve({ id: requestedCafeId }) });
}

async function completeOrder() {
  const created = await createOrder(customerToken);
  const { id } = await created.json() as { id: string };
  expect((await patchOrder(ownerToken, id, { action: "transition", status: "PREPARING", expectedStatus: "ACCEPTED" })).status).toBe(200);
  expect((await patchOrder(ownerToken, id, { action: "transition", status: "READY", expectedStatus: "PREPARING" })).status).toBe(200);
  expect((await patchOrder(ownerToken, id, { action: "settle" })).status).toBe(200);
  expect((await patchOrder(ownerToken, id, { action: "transition", status: "COMPLETED", expectedStatus: "READY" })).status).toBe(200);
  return id;
}

beforeEach(async () => {
  vi.unstubAllEnvs();
  const tag = randomUUID();
  const customer = await db.user.create({ data: { name: "Customer", email: `customer-${tag}@test.invalid`, passwordHash: "fixture-only" } });
  await db.accountApplication.create({ data: { userId: customer.id, requestedRole: "CUSTOMER", status: "APPROVED" } });
  const owner = await db.user.create({ data: { name: "Owner", email: `owner-${tag}@test.invalid`, passwordHash: "fixture-only" } });
  customerId = customer.id;
  customerToken = await createSessionToken(customer.id);
  ownerToken = await createSessionToken(owner.id);
  const cafe = await db.cafe.create({ data: { slug: `stage-b-${tag}`, name: "Stage B Cafe", city: "Test", address: "Test", published: true, verified: true, timezone: "UTC", pickupEnabled: true } });
  cafeId = cafe.id;
  cafeSlug = cafe.slug;
  await db.cafeOpeningHour.createMany({ data: Array.from({ length: 7 }, (_, dayOfWeek) => ({ cafeId, dayOfWeek, openMinute: 0, closeMinute: 1440 })) });
  await db.cafeMembership.create({ data: { cafeId, userId: owner.id, role: Role.OWNER } });
  const category = await db.menuCategory.create({ data: { cafeId, name: "Menu" } });
  const a = await db.menuItem.create({ data: { cafeId, categoryId: category.id, name: "A", priceMinor: 100 } });
  const b = await db.menuItem.create({ data: { cafeId, categoryId: category.id, name: "B", priceMinor: 100 } });
  itemA = a.id;
  itemB = b.id;
});

afterAll(async () => db.$disconnect());
afterEach(() => vi.unstubAllEnvs());

describe("Stage B order integrity through HTTP route handlers", () => {
  it("allows an approved CUSTOMER application to save a cart and check out", async () => {
    const saved = await saveCart(customerToken, [{ itemId: itemA, quantity: 1, modifiers: [] }]);
    expect(saved.response.status).toBe(200);
    const checkedOut = await checkout(customerToken, saved.cart);
    expect(checkedOut.status).toBe(201);
    expect(await db.order.count({ where: { customerId } })).toBe(1);
  });

  it("starts cash pickup orders as ACCEPTED with system auto-accept history", async () => {
    const response = await createOrder(customerToken);
    const order = await response.json() as { id: string; status: string };
    expect(order.status).toBe("ACCEPTED");
    expect(await db.orderEvent.findFirst({ where: { orderId: order.id } })).toMatchObject({ actorId: "system", action: "ORDER_AUTO_ACCEPTED", fromStatus: "PENDING", toStatus: "ACCEPTED", note: "auto-accepted" });
  });

  it("creates exactly one receipt from stored totals and item snapshots when pickup completes", async () => {
    const orderId = await completeOrder();
    const receipts = await db.receipt.findMany({ where: { orderId } });
    expect(receipts).toHaveLength(1);
    expect(receipts[0]).toMatchObject({ orderId, cafeId, subtotalMinor: 100, totalMinor: 100, currency: "IRR", paymentMethod: "PAY_AT_PICKUP", customerName: "Customer" });
    expect(receipts[0].itemsSnapshot).toMatchObject([{ itemName: "A", quantity: 1, unitPriceMinor: 100, lineTotalMinor: 100, currency: "IRR" }]);
  });

  it("does not create another receipt when completion is retried", async () => {
    const orderId = await completeOrder();
    expect((await patchOrder(ownerToken, orderId, { action: "transition", status: "COMPLETED", expectedStatus: "READY" })).status).toBe(409);
    expect(await db.receipt.count({ where: { orderId } })).toBe(1);
  });

  it("does not create receipts for rejected or cancelled orders", async () => {
    const rejectedResponse = await createOrder(customerToken);
    const { id: rejectedId } = await rejectedResponse.json() as { id: string };
    expect((await patchOrder(ownerToken, rejectedId, { action: "reject", reasonCode: "CAFE_CLOSED" })).status).toBe(200);

    const otherCustomer = await db.user.create({ data: { name: "Customer Two", email: `customer-two-${randomUUID()}@test.invalid`, passwordHash: "fixture-only" } });
    await db.accountApplication.create({ data: { userId: otherCustomer.id, requestedRole: "CUSTOMER", status: "APPROVED" } });
    const cancelledResponse = await createOrder(await createSessionToken(otherCustomer.id));
    const { id: cancelledId } = await cancelledResponse.json() as { id: string };
    await db.order.update({ where: { id: cancelledId }, data: { status: "PENDING" } });
    expect((await patchOrder(await createSessionToken(otherCustomer.id), cancelledId, { action: "cancel" })).status).toBe(200);
    expect(await db.receipt.count({ where: { orderId: { in: [rejectedId, cancelledId] } } })).toBe(0);
  });

  it("keeps receipt item prices unchanged after menu prices change", async () => {
    const orderId = await completeOrder();
    const before = await db.receipt.findUniqueOrThrow({ where: { orderId } });
    await db.menuItem.update({ where: { id: itemA }, data: { priceMinor: 500 } });
    const response = await getReceipt(customerToken, orderId);
    const after = await response.json() as typeof before;
    expect(response.status).toBe(200);
    expect(after.itemsSnapshot).toEqual(before.itemsSnapshot);
    expect(after.totalMinor).toBe(before.totalMinor);
  });

  it("scopes receipt reads to the customer, café owners, and managers", async () => {
    const orderId = await completeOrder();
    expect((await getReceipt(customerToken, orderId)).status).toBe(200);

    const otherCustomer = await db.user.create({ data: { name: "Other customer", email: `other-${randomUUID()}@test.invalid`, passwordHash: "fixture-only" } });
    await db.accountApplication.create({ data: { userId: otherCustomer.id, requestedRole: "CUSTOMER", status: "APPROVED" } });
    expect((await getReceipt(await createSessionToken(otherCustomer.id), orderId)).status).toBe(404);

    const manager = await db.user.create({ data: { name: "Receipt manager", email: `manager-${randomUUID()}@test.invalid`, passwordHash: "fixture-only" } });
    await db.cafeMembership.create({ data: { userId: manager.id, cafeId, role: Role.MANAGER } });
    expect((await getReceipt(await createSessionToken(manager.id), orderId)).status).toBe(200);
    expect((await getReceipt(ownerToken, orderId)).status).toBe(200);

    const kitchen = await db.user.create({ data: { name: "Receipt kitchen", email: `kitchen-${randomUUID()}@test.invalid`, passwordHash: "fixture-only" } });
    await db.cafeMembership.create({ data: { userId: kitchen.id, cafeId, role: Role.KITCHEN } });
    expect((await getReceipt(await createSessionToken(kitchen.id), orderId)).status).toBe(403);

    const waiter = await db.user.create({ data: { name: "Receipt waiter", email: `waiter-${randomUUID()}@test.invalid`, passwordHash: "fixture-only" } });
    await db.cafeMembership.create({ data: { userId: waiter.id, cafeId, role: Role.WAITER } });
    expect((await getReceipt(await createSessionToken(waiter.id), orderId)).status).toBe(403);
  });

  it("requires admin override and justified-view permission, reason, and audit for receipt access", async () => {
    const orderId = await completeOrder();
    async function adminWith(permissions: PlatformPermissionCode[]) {
      const user = await db.user.create({ data: { name: "Receipt admin", email: `receipt-admin-${randomUUID()}@test.invalid`, passwordHash: "fixture-only", platformRole: "ADMIN" } });
      await db.platformPermission.createMany({ data: permissions.map(permission => ({ userId: user.id, permission, grantedById: "receipt-test" })) });
      return { userId: user.id, token: await createSessionToken(user.id) };
    }
    const viewOnly = await adminWith([PlatformPermissionCode.ORDERS_VIEW_JUSTIFIED]);
    const overrideOnly = await adminWith([PlatformPermissionCode.ORDERS_OVERRIDE]);
    expect((await getReceipt(viewOnly.token, orderId, "Support receipt review reason.")).status).toBe(403);
    expect((await getReceipt(overrideOnly.token, orderId, "Support receipt review reason.")).status).toBe(403);

    const admin = await adminWith([PlatformPermissionCode.ORDERS_OVERRIDE, PlatformPermissionCode.ORDERS_VIEW_JUSTIFIED]);
    expect((await getReceipt(admin.token, orderId, "short")).status).toBe(400);
    expect((await getReceipt(admin.token, orderId, "Support receipt review reason.")).status).toBe(200);
    expect(await db.auditLog.count({ where: { actorId: admin.userId, action: "RECEIPT_VIEWED", targetType: "Receipt" } })).toBe(1);
  });

  it("allows production checkout with cash at the counter when the café has pickup enabled", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("PAYMENT_PROVIDER", "");
    const saved = await saveCart(customerToken, [{ itemId: itemA, quantity: 1, modifiers: [] }]);
    const response = await checkout(customerToken, saved.cart, undefined, { paymentMethod: "CASH_AT_COUNTER" });
    expect(response.status).toBe(201);
    const order = await db.order.findFirstOrThrow({ where: { customerId } });
    expect(order.paymentMethod).toBe("PAY_AT_PICKUP");
  });

  it("returns 503 without consuming a cart when cash at the counter is disabled", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("PAYMENT_PROVIDER", "");
    const saved = await saveCart(customerToken, [{ itemId: itemA, quantity: 1, modifiers: [] }]);
    await db.cafe.update({ where: { id: cafeId }, data: { pickupEnabled: false } });
    const response = await checkout(customerToken, saved.cart, undefined, { paymentMethod: "CASH_AT_COUNTER" });
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: "CASH_AT_COUNTER_UNAVAILABLE" });
    expect(await db.order.count({ where: { customerId } })).toBe(0);
    expect((await db.cart.findUniqueOrThrow({ where: { userId: customerId } })).checkedOutAt).toBeNull();
  });

  it("returns 503 without consuming a cart when online payment has no provider", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("PAYMENT_PROVIDER", "");
    const saved = await saveCart(customerToken, [{ itemId: itemA, quantity: 1, modifiers: [] }]);
    const response = await checkout(customerToken, saved.cart, undefined, { paymentMethod: "ONLINE" });
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: "PAYMENT_PROVIDER_UNAVAILABLE" });
    expect(await db.order.count({ where: { customerId } })).toBe(0);
    expect((await db.cart.findUniqueOrThrow({ where: { userId: customerId } })).checkedOutAt).toBeNull();
  });

  it("keeps online checkout unavailable until an actual payment adapter exists", async () => {
    vi.stubEnv("PAYMENT_PROVIDER", "stripe");
    const saved = await saveCart(customerToken, [{ itemId: itemA, quantity: 1, modifiers: [] }]);
    const response = await checkout(customerToken, saved.cart, undefined, { paymentMethod: "ONLINE" });
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: "ONLINE_PAYMENT_UNAVAILABLE" });
    expect(await db.order.count({ where: { customerId } })).toBe(0);
    expect((await db.cart.findUniqueOrThrow({ where: { userId: customerId } })).checkedOutAt).toBeNull();
  });

  it("creates one order and one payment for duplicate checkout with the same Idempotency-Key", async () => {
    const saved = await saveCart(customerToken, [{ itemId: itemA, quantity: 1, modifiers: [] }]);
    const key = randomUUID();
    const first = await checkout(customerToken, saved.cart, key);
    const firstBody = await first.json() as { id: string };
    const second = await checkout(customerToken, saved.cart, key);
    const secondBody = await second.json() as { id: string };
    expect(firstBody.id).toBe(secondBody.id);
    expect(await db.order.count({ where: { customerId } })).toBe(1);
    expect(await db.payment.count({ where: { order: { customerId } } })).toBe(1);
  });

  it("rejects reuse of an idempotency key for different cart contents", async () => {
    const key = randomUUID();
    const first = await saveCart(customerToken, [{ itemId: itemA, quantity: 1, modifiers: [] }]);
    await checkout(customerToken, first.cart, key);
    const changed = await saveCart(customerToken, [{ itemId: itemB, quantity: 1, modifiers: [] }]);
    const response = await checkout(customerToken, changed.cart, key);
    expect(response.status).toBe(409);
    expect((await response.json()).code).toBe("IDEMPOTENCY_CONFLICT");
    expect(await db.order.count({ where: { customerId } })).toBe(1);
  });

  it("uses server prices when the client sends a forged total", async () => {
    const saved = await saveCart(customerToken, [{ itemId: itemA, quantity: 1, modifiers: [] }]);
    const response = await checkout(customerToken, saved.cart, undefined, { expectedTotal: 1, lines: [{ itemId: itemA, quantity: 20, modifiers: [] }] });
    expect(response.status).toBe(201);
    const order = await db.order.findFirstOrThrow({ where: { customerId } });
    expect(order.totalMinor).toBe(100);
    expect(order.currency).toBe("IRR");
    expect((await db.orderLine.findFirstOrThrow({ where: { orderId: order.id } })).currency).toBe("IRR");
  });

  it("detects changed line prices even when the cart total stays the same", async () => {
    const saved = await saveCart(customerToken, [{ itemId: itemA, quantity: 1, modifiers: [] }, { itemId: itemB, quantity: 1, modifiers: [] }]);
    await db.menuItem.update({ where: { id: itemA }, data: { priceMinor: 150 } });
    await db.menuItem.update({ where: { id: itemB }, data: { priceMinor: 50 } });
    const response = await checkout(customerToken, saved.cart);
    expect(response.status).toBe(409);
    expect((await response.json()).code).toBe("PRICE_CHANGED");
    expect(await db.order.count({ where: { customerId } })).toBe(0);
  });

  it("refuses a mixed-currency cart", async () => {
    await db.menuItem.update({ where: { id: itemB }, data: { currency: "USD" } });
    const saved = await saveCart(customerToken, [{ itemId: itemA, quantity: 1, modifiers: [] }, { itemId: itemB, quantity: 1, modifiers: [] }]);
    expect(saved.response.status).toBe(400);
    expect(saved.cart).toMatchObject({ code: "MIXED_CURRENCY" });
  });

  it("refuses checkout totals outside the PostgreSQL integer range", async () => {
    await db.menuItem.update({ where: { id: itemA }, data: { priceMinor: 150_000_000 } });
    const saved = await saveCart(customerToken, [{ itemId: itemA, quantity: 20, modifiers: [] }]);
    expect(saved.response.status).toBe(400);
    expect(saved.cart).toMatchObject({ code: "PRICE_OVERFLOW" });
  });

  it("persists a server cart and returns recalculated items and totals after a refresh", async () => {
    const saved = await saveCart(customerToken, [{ itemId: itemA, quantity: 2, modifiers: [] }]);
    expect(saved.response.status).toBe(200);
    const refreshed = await ordersGet(new Request("http://cafehub.test/api/orders", { headers: { authorization: `Bearer ${customerToken}` } }));
    expect(refreshed.status).toBe(200);
    expect(await refreshed.json()).toMatchObject({ cart: { cafeId, lines: [{ itemId: itemA, quantity: 2 }], total: 200, currency: "IRR", quoteHash: saved.cart.quoteHash } });
  });

  it("catches an item made unavailable after it was added to the cart", async () => {
    const saved = await saveCart(customerToken, [{ itemId: itemA, quantity: 1, modifiers: [] }]);
    await db.menuItem.update({ where: { id: itemA }, data: { available: false } });
    const response = await checkout(customerToken, saved.cart);
    expect(response.status).toBe(409);
    expect((await response.json()).code).toBe("AVAILABILITY_CHANGED");
  });

  it("checks pickup at the opening boundary in the café timezone", async () => {
    const saved = await saveCart(customerToken, [{ itemId: itemA, quantity: 1, modifiers: [] }]);
    await db.cafe.update({ where: { id: cafeId }, data: { timezone: "America/New_York", pickupEnabled: true } });
    await db.cafeOpeningHour.deleteMany({ where: { cafeId } });
    await db.cafeOpeningHour.create({ data: { cafeId, dayOfWeek: 1, openMinute: 540, closeMinute: 600 } });
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date("2026-01-05T13:59:59.000Z"));
      const beforeOpen = await checkout(customerToken, saved.cart);
      expect(beforeOpen.status).toBe(409);
      expect((await beforeOpen.json()).code).toBe("PICKUP_CLOSED");
      vi.setSystemTime(new Date("2026-01-05T14:00:00.000Z"));
      expect((await checkout(customerToken, saved.cart)).status).toBe(201);
    } finally {
      vi.useRealTimers();
    }
  });

  it("refuses checkout during an active café closure", async () => {
    const now = new Date();
    await db.cafeClosure.create({ data: { cafeId, startsAt: new Date(now.getTime() - 60_000), endsAt: new Date(now.getTime() + 60_000), reason: "Test closure" } });
    const response = await createOrder(customerToken);
    expect(response.status).toBe(409);
    expect((await response.json()).code).toBe("PICKUP_CLOSED");
  });

  it.each(invalidTransitions)("rejects invalid transition %s to %s without changing the order", async (current, next) => {
    const created = await createOrder(customerToken);
    const order = await created.json() as { id: string };
    await db.order.update({ where: { id: order.id }, data: { status: current } });
    const response = await orderPatch(new Request(`http://cafehub.test/api/orders/${order.id}`, {
      method: "PATCH",
      headers: { authorization: `Bearer ${ownerToken}`, "content-type": "application/json" },
      body: JSON.stringify({ action: "transition", status: next, expectedStatus: current }),
    }), { params: Promise.resolve({ id: order.id }) });
    expect(response.status).toBe(409);
    expect((await db.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe(current);
  });

  it("refuses generic transition to REJECTED for every role; dedicated reject action succeeds", async () => {
    const created = await createOrder(customerToken);
    const { id } = await created.json() as { id: string };
    const staffTokens = await Promise.all([Role.MANAGER, Role.KITCHEN, Role.WAITER].map(async role => {
      const staff = await db.user.create({ data: { name: role, email: `${role.toLowerCase()}-${randomUUID()}@test.invalid`, passwordHash: "fixture-only" } });
      await db.cafeMembership.create({ data: { cafeId, userId: staff.id, role } });
      return createSessionToken(staff.id);
    }));
    const admin = await db.user.create({ data: { name: "Platform admin", email: `admin-${randomUUID()}@test.invalid`, passwordHash: "fixture-only", platformRole: "ADMIN" } });
    const tokens = [customerToken, ownerToken, ...staffTokens, await createSessionToken(admin.id)];

    for (const token of tokens) {
      const response = await patchOrder(token, id, { action: "transition", status: "REJECTED", expectedStatus: "ACCEPTED" });
      expect(response.status).toBe(400);
    }
    expect((await db.order.findUniqueOrThrow({ where: { id } })).status).toBe("ACCEPTED");

    const rejection = await patchOrder(ownerToken, id, { action: "reject", reasonCode: "CAFE_CLOSED" });
    expect(rejection.status).toBe(200);
    expect((await db.order.findUniqueOrThrow({ where: { id } })).status).toBe("REJECTED");
  });

  it("rejects a stale expected state through the transition API", async () => {
    const created = await createOrder(customerToken);
    const order = await created.json() as { id: string };
    await db.order.update({ where: { id: order.id }, data: { status: "ACCEPTED" } });
    const response = await orderPatch(new Request(`http://cafehub.test/api/orders/${order.id}`, {
      method: "PATCH",
      headers: { authorization: `Bearer ${ownerToken}`, "content-type": "application/json" },
      body: JSON.stringify({ action: "transition", status: "PREPARING", expectedStatus: "PENDING" }),
    }), { params: Promise.resolve({ id: order.id }) });
    expect(response.status).toBe(409);
    expect((await db.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("ACCEPTED");
  });

  it("accepts the status-picker body and rejects a body without expectedStatus", async () => {
    const created = await createOrder(customerToken);
    const { id } = await created.json() as { id: string };
    const validBody = { action: "transition", status: "PREPARING", expectedStatus: "ACCEPTED" };
    const valid = await patchOrder(ownerToken, id, validBody);
    expect(valid.status).toBe(200);
    expect((await db.order.findUniqueOrThrow({ where: { id } })).status).toBe("PREPARING");

    const invalid = await patchOrder(ownerToken, id, { action: "transition", status: "READY" });
    expect(invalid.status).toBe(400);
    expect((await db.order.findUniqueOrThrow({ where: { id } })).status).toBe("PREPARING");
  });

  it("rejects an OUT_OF_ITEM request without itemIds", async () => {
    const created = await createOrder(customerToken);
    const { id } = await created.json() as { id: string };
    const response = await patchOrder(ownerToken, id, { action: "reject", reasonCode: "OUT_OF_ITEM" });
    expect(response.status).toBe(400);
    expect((await db.order.findUniqueOrThrow({ where: { id } })).status).toBe("ACCEPTED");
  });

  it("rejects OTHER with a short note", async () => {
    const created = await createOrder(customerToken);
    const { id } = await created.json() as { id: string };
    const response = await patchOrder(ownerToken, id, { action: "reject", reasonCode: "OTHER", note: "too short" });
    expect(response.status).toBe(400);
    expect((await db.order.findUniqueOrThrow({ where: { id } })).status).toBe("ACCEPTED");
  });

  it("owner rejection stores the reason and writes an audit row", async () => {
    const created = await createOrder(customerToken);
    const { id } = await created.json() as { id: string };
    const response = await patchOrder(ownerToken, id, { action: "reject", reasonCode: "OTHER", itemIds: [], note: "Counter service is unavailable.", markUnavailable: false });
    expect(response.status).toBe(200);
    expect(await db.order.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: "REJECTED", rejectionCode: "OTHER", rejectionNote: "Counter service is unavailable." });
    expect(await db.auditLog.findFirst({ where: { targetId: id, action: "ORDER_REJECTED" } })).toMatchObject({ actorId: expect.any(String), targetType: "Order", targetId: id, reason: "Counter service is unavailable." });
  });

  it("REJECTED is terminal", async () => {
    const created = await createOrder(customerToken);
    const { id } = await created.json() as { id: string };
    expect((await patchOrder(ownerToken, id, { action: "reject", reasonCode: "CAFE_CLOSED" })).status).toBe(200);
    const second = await patchOrder(ownerToken, id, { action: "reject", reasonCode: "CAFE_CLOSED" });
    expect(second.status).toBe(409);
    expect((await db.order.findUniqueOrThrow({ where: { id } })).status).toBe("REJECTED");
  });

  it("OUT_OF_ITEM can mark only selected order items unavailable and audits the action", async () => {
    const created = await createOrder(customerToken, [{ itemId: itemA, quantity: 1, modifiers: [] }, { itemId: itemB, quantity: 1, modifiers: [] }]);
    const { id } = await created.json() as { id: string };
    const response = await patchOrder(ownerToken, id, { action: "reject", reasonCode: "OUT_OF_ITEM", itemIds: [itemA], markUnavailable: true });
    expect(response.status).toBe(200);
    expect(await db.menuItem.findUniqueOrThrow({ where: { id: itemA } })).toMatchObject({ available: false });
    expect(await db.menuItem.findUniqueOrThrow({ where: { id: itemB } })).toMatchObject({ available: true });
    const publicMenu = await catalogMenuGet(new Request(`http://cafehub.test/api/catalog/${cafeSlug}/menu`), { params: Promise.resolve({ slug: cafeSlug }) });
    const menu = await publicMenu.json() as { categories: { items: { id: string }[] }[] };
    expect(menu.categories.flatMap(category => category.items).map(item => item.id)).not.toContain(itemA);
    expect(menu.categories.flatMap(category => category.items).map(item => item.id)).toContain(itemB);
    expect(await db.auditLog.findFirst({ where: { targetId: id, action: "ORDER_REJECTED" } })).toMatchObject({ details: { reasonCode: "OUT_OF_ITEM", itemIds: [itemA], markUnavailable: true } });
  });

  it("denies MANAGER rejection and status changes while OWNER rejection succeeds", async () => {
    const manager = await db.user.create({ data: { name: "Manager", email: `manager-${randomUUID()}@test.invalid`, passwordHash: "fixture-only" } });
    await db.cafeMembership.create({ data: { cafeId, userId: manager.id, role: Role.MANAGER } });
    const response = await createOrder(customerToken);
    const { id } = await response.json() as { id: string };
    const managerToken = await createSessionToken(manager.id);
    expect((await patchOrder(managerToken, id, { action: "reject", reasonCode: "CAFE_CLOSED" })).status).toBe(403);
    expect((await patchOrder(managerToken, id, { action: "transition", status: "PREPARING", expectedStatus: "ACCEPTED" })).status).toBe(403);
    expect((await db.order.findUniqueOrThrow({ where: { id } })).status).toBe("ACCEPTED");
    expect((await patchOrder(ownerToken, id, { action: "reject", reasonCode: "CAFE_CLOSED" })).status).toBe(200);
  });

  it("lists café receipts for OWNER and MANAGER only within their exact café", async () => {
    const orderId = await completeOrder();
    const manager = await db.user.create({ data: { name: "Manager", email: `manager-${randomUUID()}@test.invalid`, passwordHash: "fixture-only" } });
    await db.cafeMembership.create({ data: { cafeId, userId: manager.id, role: Role.MANAGER } });
    const managerToken = await createSessionToken(manager.id);
    const ownerResponse = await getCafeReceipts(ownerToken);
    const managerResponse = await getCafeReceipts(managerToken);
    expect(ownerResponse.status).toBe(200);
    expect(managerResponse.status).toBe(200);
    expect(await managerResponse.json()).toEqual([expect.objectContaining({ orderId, receiptNumber: expect.any(String), totalMinor: 100, currency: "IRR", issuedAt: expect.any(String) })]);
    expect((await getCafeReceipts(customerToken)).status).toBe(404);

    const otherCafe = await db.cafe.create({ data: { slug: `other-${randomUUID()}`, name: "Other Cafe", city: "Test", address: "Test", published: true, verified: true, timezone: "UTC", pickupEnabled: true } });
    expect((await getCafeReceipts(managerToken, otherCafe.id)).status).toBe(404);
  });

  it("denies KITCHEN access to café and individual receipts", async () => {
    const orderId = await completeOrder();
    const kitchen = await db.user.create({ data: { name: "Kitchen", email: `kitchen-${randomUUID()}@test.invalid`, passwordHash: "fixture-only" } });
    await db.cafeMembership.create({ data: { cafeId, userId: kitchen.id, role: Role.KITCHEN } });
    const kitchenToken = await createSessionToken(kitchen.id);
    expect((await getCafeReceipts(kitchenToken)).status).toBe(403);
    expect((await getReceipt(kitchenToken, orderId)).status).toBe(403);
  });

  it("allows KITCHEN to accept orders and move them through preparation and ready", async () => {
    const response = await createOrder(customerToken);
    const { id } = await response.json() as { id: string };
    const kitchen = await db.user.create({ data: { name: "Kitchen", email: `kitchen-${randomUUID()}@test.invalid`, passwordHash: "fixture-only" } });
    await db.cafeMembership.create({ data: { cafeId, userId: kitchen.id, role: Role.KITCHEN } });
    const token = await createSessionToken(kitchen.id);
    await db.order.update({ where: { id }, data: { status: "PENDING" } });
    expect((await patchOrder(token, id, { action: "transition", status: "ACCEPTED", expectedStatus: "PENDING" })).status).toBe(200);
    expect((await patchOrder(token, id, { action: "transition", status: "PREPARING", expectedStatus: "ACCEPTED" })).status).toBe(200);
    expect((await patchOrder(token, id, { action: "transition", status: "READY", expectedStatus: "PREPARING" })).status).toBe(200);
  });

  it.each([Role.KITCHEN, Role.WAITER])("denies %s from rejecting an order", async role => {
    const staff = await db.user.create({ data: { name: role, email: `${role.toLowerCase()}-${randomUUID()}@test.invalid`, passwordHash: "fixture-only" } });
    await db.cafeMembership.create({ data: { cafeId, userId: staff.id, role } });
    const response = await createOrder(customerToken);
    const { id } = await response.json() as { id: string };
    expect((await patchOrder(await createSessionToken(staff.id), id, { action: "reject", reasonCode: "CAFE_CLOSED" })).status).toBe(403);
  });

  it("requires orders.override for platform rejection and audits an authorized override", async () => {
    const unprivileged = await db.user.create({ data: { name: "Admin without override", email: `admin-${randomUUID()}@test.invalid`, passwordHash: "fixture-only", platformRole: "ADMIN" } });
    const orderResponse = await createOrder(customerToken);
    const { id } = await orderResponse.json() as { id: string };
    expect((await patchOrder(await createSessionToken(unprivileged.id), id, { action: "reject", reasonCode: "CAFE_CLOSED", note: "Administrative review required." })).status).toBe(403);

    const admin = await db.user.create({ data: { name: "Admin with override", email: `admin-override-${randomUUID()}@test.invalid`, passwordHash: "fixture-only", platformRole: "ADMIN" } });
    await db.platformPermission.create({ data: { userId: admin.id, permission: PlatformPermissionCode.ORDERS_OVERRIDE, grantedById: "test" } });
    const response = await patchOrder(await createSessionToken(admin.id), id, { action: "reject", reasonCode: "CAFE_CLOSED", note: "Administrative review required." });
    expect(response.status).toBe(200);
    expect(await db.auditLog.findFirst({ where: { targetId: id, action: "ORDER_REJECTION_OVERRIDE" } })).toMatchObject({ actorId: admin.id, targetType: "Order", reason: "Administrative review required." });
  });

  it("returns the original settlement on retry", async () => {
    const created = await createOrder(customerToken);
    const order = await created.json() as { id: string };
    await db.order.update({ where: { id: order.id }, data: { status: "READY" } });
    const request = () => orderPatch(new Request(`http://cafehub.test/api/orders/${order.id}`, {
      method: "PATCH",
      headers: { authorization: `Bearer ${ownerToken}`, "content-type": "application/json" },
      body: JSON.stringify({ action: "settle" }),
    }), { params: Promise.resolve({ id: order.id }) });
    const first = await request();
    const firstBody = await first.json() as { payment: { id: string } };
    const second = await request();
    const secondBody = await second.json() as { payment: { id: string } };
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(secondBody.payment.id).toBe(firstBody.payment.id);
    expect(await db.payment.count({ where: { orderId: order.id } })).toBe(1);
  });

  it("creates one order for parallel requests without an idempotency key", async () => {
    const saved = await saveCart(customerToken, [{ itemId: itemA, quantity: 1, modifiers: [] }]);
    const requests = [checkout(customerToken, saved.cart), checkout(customerToken, saved.cart)];
    const responses = await Promise.all(requests);
    const bodies = await Promise.all(responses.map(response => response.json() as Promise<{ id: string }>));
    expect(responses.every(response => response.status === 201)).toBe(true);
    expect(bodies[0].id).toBe(bodies[1].id);
    expect(await db.order.count({ where: { customerId } })).toBe(1);
    expect(await db.payment.count({ where: { order: { customerId } } })).toBe(1);
  });
});
