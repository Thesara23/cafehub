import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { PrismaClient, Role } from "@prisma/client";
import { canReadOrder, lockMembership } from "./access";
import { requireTestDatabase } from "./environment";
import { createPickupOrder, quoteCart, settleOrder, transitionOrder } from "./orders";
requireTestDatabase();
const db = new PrismaClient();
let owner: string, kitchen: string, waiter: string, customer: string, cafe: string, order: string, itemId: string;
beforeEach(async () => {
  const tag = randomUUID();
  const users = await Promise.all(["owner", "kitchen", "waiter", "customer"].map(name => db.user.create({ data: { name, email: name + tag + "@test.invalid", passwordHash: "fixture-only" } })));
  [owner, kitchen, waiter, customer] = users.map(u => u.id);
  const c = await db.cafe.create({ data: { slug: tag, name: "Test", city: "Test", address: "Test", published: true, verified: true, timezone: "UTC", pickupEnabled: true } });
  cafe = c.id;
  await db.cafeOpeningHour.createMany({ data: Array.from({ length: 7 }, (_, dayOfWeek) => ({ cafeId: cafe, dayOfWeek, openMinute: 0, closeMinute: 1440 })) });
  await db.cafeMembership.createMany({ data: [{ userId: owner, cafeId: cafe, role: Role.OWNER }, { userId: kitchen, cafeId: cafe, role: Role.KITCHEN }, { userId: waiter, cafeId: cafe, role: Role.WAITER }] });
  const category = await db.menuCategory.create({ data: { cafeId: cafe, name: "Test" } });
  const item = await db.menuItem.create({ data: { cafeId: cafe, categoryId: category.id, name: "Test", priceMinor: 100 } });
  itemId = item.id;
  const initialQuote = await quoteCart(cafe, [{ itemId: item.id, quantity: 1, modifiers: [] }]);
  order = (await createPickupOrder(customer, { cafeId: cafe, lines: [{ itemId: item.id, quantity: 1, modifiers: [] }], idempotencyKey: tag, expectedQuoteHash: initialQuote.quoteHash })).id;
});
afterAll(() => db.$disconnect());
describe("Stage A order authority", () => {
  async function ready() { await db.order.update({ where: { id: order }, data: { status: "READY" } }); }
  it("owner settles and completes", async () => { await ready(); await settleOrder(owner, order); expect((await transitionOrder(owner, order, "COMPLETED", "READY", ["OWNER", "KITCHEN"])).status).toBe("COMPLETED"); });
  it("kitchen can prepare", async () => { await transitionOrder(kitchen, order, "ACCEPTED", "PENDING", ["OWNER", "KITCHEN"]); await transitionOrder(kitchen, order, "PREPARING", "ACCEPTED", ["OWNER", "KITCHEN"]); expect((await transitionOrder(kitchen, order, "READY", "PREPARING", ["OWNER", "KITCHEN"])).status).toBe("READY"); });
  it.each(["kitchen", "waiter", "customer"])("%s cannot settle or complete paid handoff", async role => {
    await ready(); const actor = role === "kitchen" ? kitchen : role === "waiter" ? waiter : customer;
    await expect(settleOrder(actor, order)).rejects.toThrow("FORBIDDEN");
    await db.order.update({ where: { id: order }, data: { paymentStatus: "SETTLED" } });
    await expect(transitionOrder(actor, order, "COMPLETED", "READY", ["OWNER", "KITCHEN", "WAITER", "CUSTOMER"])).rejects.toThrow("FORBIDDEN");
  });
  it("owner cannot complete unsettled handoff", async () => { await ready(); await expect(transitionOrder(owner, order, "COMPLETED", "READY", ["OWNER"])).rejects.toMatchObject({ code: "SETTLEMENT_REQUIRED" }); });
  it("membership revoked before write is denied", async () => { await ready(); await db.cafeMembership.deleteMany({ where: { userId: owner, cafeId: cafe } }); await expect(settleOrder(owner, order)).rejects.toThrow("FORBIDDEN"); });
  it("concurrent state changes have one winner", async () => { const results = await Promise.allSettled([transitionOrder(kitchen, order, "ACCEPTED", "PENDING", ["KITCHEN"]), transitionOrder(kitchen, order, "ACCEPTED", "PENDING", ["KITCHEN"])]); expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1); });
});

describe("Existing order regression coverage, isolated fixtures", () => {
  it("keeps order reads customer and cafe scoped", async () => {
    const record = await db.order.findUniqueOrThrow({ where: { id: order } });
    const outsider = await db.user.create({ data: { name: "Other", email: randomUUID() + "@test.invalid", passwordHash: "fixture" } });
    expect(await canReadOrder(outsider.id, record)).toBe(false);
    expect(await canReadOrder(owner, record)).toBe(true);
    await expect(transitionOrder(outsider.id, order, "ACCEPTED", "PENDING", ["OWNER"])).rejects.toThrow("FORBIDDEN");
  });
  it("retries create only one order", async () => {
    const quote = await quoteCart(cafe, [{ itemId, quantity: 1, modifiers: [] }]);
    const input = { cafeId: cafe, lines: [{ itemId, quantity: 1, modifiers: [] }], idempotencyKey: randomUUID(), expectedQuoteHash: quote.quoteHash };
    const [a, b] = await Promise.all([createPickupOrder(customer, input), createPickupOrder(customer, input)]);
    expect(a.id).toBe(b.id);
  });
  it("returns price conflict for a stale quote", async () => {
    const quote = await quoteCart(cafe, [{ itemId, quantity: 1, modifiers: [] }]);
    await db.menuItem.update({ where: { id: itemId }, data: { priceMinor: 200 } });
    await expect(createPickupOrder(customer, { cafeId: cafe, lines: [{ itemId, quantity: 1, modifiers: [] }], idempotencyKey: randomUUID(), expectedQuoteHash: quote.quoteHash })).rejects.toMatchObject({ code: "PRICE_CHANGED" });
  });
  it("preserves historic line names after menu edits", async () => {
    await db.menuItem.update({ where: { id: itemId }, data: { name: "Renamed", priceMinor: 200 } });
    expect(await db.orderLine.findFirst({ where: { orderId: order } })).toMatchObject({ itemName: "Test", unitPriceMinor: 100 });
  });
  it("revocation committed after transaction starts prevents its write", async () => {
    await expect(db.$transaction(async tx => {
      await tx.order.findUniqueOrThrow({ where: { id: order } });
      await db.cafeMembership.deleteMany({ where: { userId: owner, cafeId: cafe } });
      await lockMembership(tx, owner, cafe, ["OWNER"]);
      await tx.order.update({ where: { id: order }, data: { status: "ACCEPTED" } });
    }, { isolationLevel: "Serializable" })).rejects.toBeDefined();
    expect((await db.order.findUniqueOrThrow({ where: { id: order } })).status).toBe("PENDING");
  });
});
