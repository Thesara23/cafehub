import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { RecoveryNotice } from "../app/forgot-password/recovery-notice";
import { loginFailureMessage, resetRequestMessage } from "./identity/messages";

describe("Browser identity feedback", () => {
  it("renders the recovery message with a single neutral style", () => {
    const rendered = renderToStaticMarkup(createElement(RecoveryNotice, { message: resetRequestMessage }));
    expect(rendered).toContain('class="notice neutral"');
    expect(rendered).toContain('role="status"');
    expect(rendered).toContain(resetRequestMessage);
    expect(rendered).not.toContain('role="alert"');
  });
  it("displays the server retry time for a throttled login", () => {
    expect(loginFailureMessage(429, "61", "Unable to authenticate.")).toBe("Too many sign-in attempts. Try again in 61 seconds.");
    expect(loginFailureMessage(401, null, "Unable to authenticate.")).toBe("Unable to authenticate.");
  });
});
