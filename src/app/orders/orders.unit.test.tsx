import { describe, expect, it } from "vitest";
import { orderRejectionLabel } from "./orders";

describe("customer order rejection messages", () => {
  it("shows one localized rejection message for the selected language", () => {
    expect(orderRejectionLabel("CAFE_CLOSED", "en")).toBe("The café was closed and could not prepare your order.");
    expect(orderRejectionLabel("CAFE_CLOSED", "fa")).toBe("کافه بسته بود و نتوانست سفارش شما را آماده کند.");
  });
});
