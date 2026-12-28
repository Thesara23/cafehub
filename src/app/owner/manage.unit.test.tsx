import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { t } from "@/lib/i18n";
import Owner from "./manage";
import CafeMenu from "../cafes/[slug]/menu";

describe("owner form accessibility", () => {
  it("gives standalone owner inputs accessible names", () => {
    const markup = renderToStaticMarkup(createElement(Owner, { cafes: [{
      id: "cafe-1", name: "Test Café", membershipRole: "OWNER", description: "", address: "", city: "", quiet: "UNKNOWN", wifi: "UNKNOWN", outdoorSeating: "UNKNOWN", accessible: "UNKNOWN", timezone: "UTC", pickupEnabled: true, openingHours: [], closures: [],
      categories: [{ id: "category-1", name: "Drinks", items: [{ id: "item-1", name: "Coffee", description: "", priceMinor: 100, currency: "IRR", available: true, modifierGroups: [{ id: "group-1", name: "Milk", options: [] }] }] }],
    }] }));

    for (const key of ["owner.reasonOptional", "owner.modifierGroup", "owner.optionsPlaceholder", "owner.newCategory", "owner.itemName", "owner.price"] as const) {
      expect(markup).toContain(`aria-label="${t(key, "en")}"`);
    }
  });

  it("keeps café modifier and quantity controls named for assistive technology", () => {
    const markup = renderToStaticMarkup(createElement(CafeMenu, { cafeId: "cafe-1", categories: [{ id: "category-1", name: "Drinks", items: [{ id: "item-1", name: "Coffee", description: "", priceMinor: 100, currency: "IRR", modifierGroups: [{ id: "group-1", name: "Milk choice", required: false, minSelect: 0, maxSelect: 1, options: [] }] }] }] }));
    expect(markup).toContain('aria-label="Milk choice"');
    expect(markup).toContain('aria-label="Decrease Coffee"');
    expect(markup).toContain('aria-label="Increase Coffee"');
  });
});
