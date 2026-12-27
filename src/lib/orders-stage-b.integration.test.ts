import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { PrismaClient, Role } from "@prisma/client";
import { GET as ordersGet, POST as ordersPost } from "@/app/api/orders/route";
import { PATCH as orderPatch } from "@/app/api/orders/[id]/route";
import { createSessionToken } from "@/lib/auth";
import { requireTestDatabase } from "@/lib/environment";

requireTestDatabase();
const db = new PrismaClient();
let customerId: string;
let customerToken: string;
let ownerToken: string;
let cafeId: string;
let itemA: string;
let itemB: string;
const currentStatuses = ["PENDING", "ACCEPTED", "PREPARING", "READY", "COMPLETED", "REJECTED", "CANCELLED"] as const;
const apiNextStatuses = ["ACCEPTED", "PREPARING", "READY", "COMPLETED", "REJECTED"] as const;
const allowedTransitions: Record<(typeof currentStatuses)[number], string[]> = {
  PENDING: ["ACCEPTED", "REJECTED"], ACCEPTED: ["PREPARING"], PREPARING: ["READY"], READY: ["COMPLETED"],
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

beforeEach(async () => {
  const tag = randomUUID();
  const customer = await db.user.create({ data: { name: "Customer", email: `customer-${tag}@test.invalid`, passwordHash: "fixture-only" } });
  await db.accountApplication.create({ data: { userId: customer.id, requestedRole: "CUSTOMER", status: "APPROVED" } });
  const owner = await db.user.create({ data: { name: "Owner", email: `owner-${tag}@test.invalid`, passwordHash: "fixture-only" } });
  customerId = customer.id;
  customerToken = await createSessionToken(customer.id);
  ownerToken = await createSessionToken(owner.id);
  const cafe = await db.cafe.create({ data: { slug: `stage-b-${tag}`, name: "Stage B Cafe", city: "Test", address: "Test", published: true, verified: true, timezone: "UTC", pickupEnabled: true } });
  cafeId = cafe.id;
  await db.cafeOpeningHour.createMany({ data: Array.from({ length: 7 }, (_, dayOfWeek) => ({ cafeId, dayOfWeek, openMinute: 0, closeMinute: 1440 })) });
  await db.cafeMembership.create({ data: { cafeId, userId: owner.id, role: Role.OWNER } });
  const category = await db.menuCategory.create({ data: { cafeId, name: "Menu" } });
  const a = await db.menuItem.create({ data: { cafeId, categoryId: category.id, name: "A", priceMinor: 100 } });
  const b = await db.menuItem.create({ data: { cafeId, categoryId: category.id, name: "B", priceMinor: 100 } });
  itemA = a.id;
  itemB = b.id;
});

afterAll(async () => db.$disconnect());

describe("Stage B order integrity through HTTP route handlers", () => {
  it("allows an approved CUSTOMER application to save a cart and check out", async () => {
    const saved = await saveCart(customerToken, [{ itemId: itemA, quantity: 1, modifiers: [] }]);
    expect(saved.response.status).toBe(200);
    const checkedOut = await checkout(customerToken, saved.cart);
    expect(checkedOut.status).toBe(201);
    expect(await db.order.count({ where: { customerId } })).toBe(1);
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
