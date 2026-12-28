import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  currentUser: vi.fn(),
  authorizationGuard: vi.fn(),
  hasApprovedRole: vi.fn(),
  getServerLocale: vi.fn(),
  findMemberships: vi.fn(),
  findOrders: vi.fn(),
  AuthorizationError: class AuthorizationError extends Error {},
}));

vi.mock("@/lib/auth", () => ({ currentUser: mocks.currentUser }));
vi.mock("@/lib/access", () => ({
  authorizationGuard: mocks.authorizationGuard,
  AuthorizationError: mocks.AuthorizationError,
}));
vi.mock("@/lib/account-approval/service", () => ({ accountApprovalService: { hasApprovedRole: mocks.hasApprovedRole } }));
vi.mock("@/lib/i18n/server", () => ({ getServerLocale: mocks.getServerLocale }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    cafeMembership: { findMany: mocks.findMemberships },
    order: { findMany: mocks.findOrders },
  },
}));

import OwnerPage from "./page";

describe("owner page render", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.currentUser.mockResolvedValue({ id: "owner-1", approvalStatus: "APPROVED" });
    mocks.authorizationGuard.mockResolvedValue({ actor: { id: "owner-1" } });
    mocks.getServerLocale.mockResolvedValue("en");
    mocks.findMemberships.mockResolvedValue([{
      cafeId: "cafe-1",
      cafe: {
        id: "cafe-1", name: "Owner Café", description: "", address: "Address", city: "City",
        quiet: "UNKNOWN", wifi: "UNKNOWN", outdoorSeating: "UNKNOWN", accessible: "UNKNOWN",
        timezone: "UTC", pickupEnabled: true, openingHours: [], closures: [], categories: [],
      },
    }]);
    mocks.findOrders.mockResolvedValueOnce([{
      id: "order-1", cafeId: "cafe-1", customerId: "customer-1", cartId: null, cartRevision: null,
      idempotencyKey: "fixture-key", requestFingerprint: null, status: "ACCEPTED", paymentStatus: "UNPAID",
      paymentMethod: "PAY_AT_PICKUP", currency: "IRR", subtotalMinor: 100, totalMinor: 100, note: "",
      rejectionCode: null, rejectionNote: null, rejectedById: null, rejectedAt: null,
      createdAt: new Date("2026-01-01T10:00:00Z"), updatedAt: new Date("2026-01-01T10:00:00Z"),
      cafe: { name: "Owner Café" },
      lines: [{ id: "line-1", orderId: "order-1", menuItemId: "item-1", itemName: "Coffee", quantity: 1, unitPriceMinor: 100, lineTotalMinor: 100, currency: "IRR", modifiers: [] }],
    }]).mockResolvedValueOnce([{
      id: "completed-order-1", cafeId: "cafe-1", updatedAt: new Date("2026-01-02T10:00:00Z"), totalMinor: 2500, currency: "IRR",
    }]);
  });

  it("renders the completed receipt link and active rejection controls for a signed-in owner", async () => {
    const markup = renderToStaticMarkup(await OwnerPage());

    expect(mocks.findOrders).toHaveBeenNthCalledWith(1, expect.objectContaining({
      where: { cafeId: { in: ["cafe-1"] }, status: { in: ["PENDING", "ACCEPTED", "PREPARING", "READY"] } },
    }));
    expect(mocks.findOrders).toHaveBeenNthCalledWith(2, expect.objectContaining({
      where: { cafeId: { in: ["cafe-1"] }, status: "COMPLETED" },
      orderBy: { updatedAt: "desc" },
      take: 20,
    }));
    expect(markup).toContain("Coffee");
    expect(markup).toContain("Reject order");
    expect(markup).toContain("Completed orders");
    expect(markup).toContain("Order number");
    expect(markup).toContain("href=\"/receipts/completed-order-1\"");
  });

  it("does not render completed orders for a kitchen session", async () => {
    mocks.authorizationGuard.mockRejectedValue(new mocks.AuthorizationError("No café membership."));
    mocks.hasApprovedRole.mockResolvedValue(false);

    const markup = renderToStaticMarkup(await OwnerPage());

    expect(markup).not.toContain("Completed orders");
    expect(markup).not.toContain("View receipt");
    expect(mocks.findOrders).not.toHaveBeenCalled();
  });
});
