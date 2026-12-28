import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import Admin from "./verify";

describe("admin permission-scoped controls", () => {
  it("renders no admin sections when the user has no platform permissions", () => {
    const markup = renderToStaticMarkup(createElement(Admin, { cafes: [], permissions: [] }));

    expect(markup).not.toContain("Account applications");
    expect(markup).not.toContain("User management");
    expect(markup).not.toContain("Café review");
    expect(markup).not.toContain("Audit log");
  });

  it("renders only the section whose permission was granted", () => {
    const markup = renderToStaticMarkup(createElement(Admin, { cafes: [], permissions: ["applications.review"] }));

    expect(markup).toContain("Account applications");
    expect(markup).not.toContain("User management");
    expect(markup).not.toContain("Café review");
    expect(markup).not.toContain("Open moderation reports");
  });

  it("shows the unavailable messages notice without an action control", () => {
    const markup = renderToStaticMarkup(createElement(Admin, { cafes: [], permissions: ["messages.view_justified"] }));

    expect(markup).toContain("Message support is not available yet.");
    expect(markup).not.toContain("Request message access");
    expect(markup).not.toContain("<form");
  });

  it("does not render a settings section even for a legacy settings permission", () => {
    const markup = renderToStaticMarkup(createElement(Admin, { cafes: [], permissions: ["settings.manage"] }));

    expect(markup).not.toContain("Platform settings");
    expect(markup).not.toContain("The permission is ready; platform settings controls are not implemented yet.");
  });

  it("renders order rejection controls only with orders.override", () => {
    const denied = renderToStaticMarkup(createElement(Admin, { cafes: [], permissions: ["orders.view_justified"] }));
    const allowed = renderToStaticMarkup(createElement(Admin, { cafes: [], permissions: ["orders.override"] }));

    expect(denied).not.toContain("Reject an order");
    expect(allowed).toContain("Reject an order");
    expect(allowed).toContain("name=\"orderId\"");
  });
});
