import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient, Role } from "@prisma/client";
import { canReadOrder } from "@/lib/access";
import { createPickupOrder, quoteCart, settleOrder, transitionOrder } from "@/lib/orders";

const db = new PrismaClient();
const enabled = Boolean(process.env.DATABASE_URL);
const tag = `test-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
let customer: { id: string }, stranger: { id: string }, staffA: { id: string }, staffB: { id: string };
let cafeA: { id: string }, cafeB: { id: string }, item: { id: string };

describe.skipIf(!enabled)("pickup order invariants (requires migrated PostgreSQL)", () => {
  beforeAll(async () => {
    [customer, stranger, staffA, staffB] = await Promise.all(["customer", "stranger", "staff-a", "staff-b"].map((name, i) => db.user.create({ data: { name, email: `${tag}-${i}@test.invalid`, passwordHash: "test-only" } })));
    cafeA = await db.cafe.create({ data: { slug: `${tag}-a`, name: "Test Café A", city: "Test", address: "A", published: true, verified: true } });
    cafeB = await db.cafe.create({ data: { slug: `${tag}-b`, name: "Test Café B", city: "Test", address: "B", published: true, verified: true } });
    await db.membership.createMany({ data: [{ userId: staffA.id, cafeId: cafeA.id, role: Role.KITCHEN }, { userId: staffB.id, cafeId: cafeB.id, role: Role.KITCHEN }] });
    const category = await db.menuCategory.create({ data: { cafeId: cafeA.id, name: "Test menu" } });
    item = await db.menuItem.create({ data: { cafeId: cafeA.id, categoryId: category.id, name: "Test latte", priceMinor: 12500 } });
  });

  afterAll(async () => {
    if (customer?.id) await db.order.deleteMany({ where: { customerId: customer.id } });
    if (cafeA?.id) await db.cafe.delete({ where: { id: cafeA.id } });
    if (cafeB?.id) await db.cafe.delete({ where: { id: cafeB.id } });
    if (customer?.id) await db.user.deleteMany({ where: { id: { in: [customer.id, stranger.id, staffA.id, staffB.id] } } });
    await db.$disconnect();
  });

  it("keeps customer and staff order reads café scoped", async () => {
    const order = await createPickupOrder(customer.id, { cafeId: cafeA.id, lines: [{ itemId: item.id, quantity: 1, modifiers: [] }], idempotencyKey: `${tag}-access`, expectedTotal: 12500 });
    expect(await canReadOrder(stranger.id, order)).toBe(false);
    expect(await canReadOrder(staffB.id, order)).toBe(false);
    expect(await canReadOrder(staffA.id, order)).toBe(true);
    await expect(transitionOrder(staffB.id, order.id, "ACCEPTED", ["KITCHEN"])).rejects.toThrow("FORBIDDEN");
  });

  it("creates one order for repeated checkout keys", async () => {
    const input = { cafeId: cafeA.id, lines: [{ itemId: item.id, quantity: 2, modifiers: [] }], idempotencyKey: `${tag}-duplicate`, expectedTotal: 25000 };
    const [one, two] = await Promise.all([createPickupOrder(customer.id, input), createPickupOrder(customer.id, input)]);
    expect(one.id).toBe(two.id);
    expect(await db.order.count({ where: { customerId: customer.id, idempotencyKey: input.idempotencyKey } })).toBe(1);
  });

  it("returns a reviewable quote when the menu price changes", async () => {
    const quoted = await quoteCart(cafeA.id, [{ itemId: item.id, quantity: 1, modifiers: [] }]);
    await db.menuItem.update({ where: { id: item.id }, data: { priceMinor: 14000 } });
    await expect(createPickupOrder(customer.id, { cafeId: cafeA.id, lines: [{ itemId: item.id, quantity: 1, modifiers: [] }], idempotencyKey: `${tag}-stale`, expectedTotal: quoted.total })).rejects.toMatchObject({ code: "PRICE_CHANGED", details: { total: 14000 } });
  });

  it("preserves order snapshots and allows only one concurrent state change", async () => {
    const order = await createPickupOrder(customer.id, { cafeId: cafeA.id, lines: [{ itemId: item.id, quantity: 1, modifiers: [] }], idempotencyKey: `${tag}-concurrent`, expectedTotal: 14000 });
    await db.menuItem.update({ where: { id: item.id }, data: { name: "Renamed latte", priceMinor: 16000 } });
    expect((await db.orderLine.findFirstOrThrow({ where: { orderId: order.id } })).itemName).toBe("Test latte");
    const attempts = await Promise.allSettled([transitionOrder(staffA.id, order.id, "ACCEPTED", ["KITCHEN"]), transitionOrder(staffA.id, order.id, "ACCEPTED", ["KITCHEN"])]);
    expect(attempts.filter(result => result.status === "fulfilled")).toHaveLength(1);
    expect(await db.order.count({ where: { id: order.id, status: "ACCEPTED" } })).toBe(1);
  });

  it("requires pickup settlement before completing handoff", async () => {
    const order = await createPickupOrder(customer.id, { cafeId: cafeA.id, lines: [{ itemId: item.id, quantity: 1, modifiers: [] }], idempotencyKey: `${tag}-handoff`, expectedTotal: 16000 });
    await expect(settleOrder(staffA.id, order.id)).rejects.toMatchObject({ code: "INVALID_PAYMENT" });
    await transitionOrder(staffA.id, order.id, "ACCEPTED", ["KITCHEN"]);
    await transitionOrder(staffA.id, order.id, "PREPARING", ["KITCHEN"]);
    await transitionOrder(staffA.id, order.id, "READY", ["KITCHEN"]);
    await expect(transitionOrder(staffA.id, order.id, "COMPLETED", ["KITCHEN"])).rejects.toMatchObject({ code: "SETTLEMENT_REQUIRED" });
    await settleOrder(staffA.id, order.id);
    const complete = await transitionOrder(staffA.id, order.id, "COMPLETED", ["KITCHEN"]);
    expect(complete.paymentStatus).toBe("SETTLED");
    expect(complete.status).toBe("COMPLETED");
  });
});
