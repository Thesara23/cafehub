import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import PasswordField, { hidePasswordFields, nextPasswordVisibility, passwordInputType, passwordVisibilityMessageKey } from "./identity/password-field";
import { t } from "@/lib/i18n";

describe("password visibility control", () => {
  it("toggles visibility and updates its accessible bilingual label", () => {
    expect(nextPasswordVisibility(false)).toBe(true);
    expect(passwordInputType(nextPasswordVisibility(false))).toBe("text");
    expect(t(passwordVisibilityMessageKey(true), "en")).toBe("Hide password");
    expect(t(passwordVisibilityMessageKey(true), "fa")).toBe("پنهان کردن گذرواژه");
    expect(nextPasswordVisibility(true)).toBe(false);
    expect(passwordInputType(nextPasswordVisibility(true))).toBe("password");
    expect(t(passwordVisibilityMessageKey(false), "en")).toBe("Show password");
  });

  it("hides every password input on submit without changing its value", () => {
    const inputs = [{ type: "text", value: "unchanged-secret" }, { type: "text", value: "same-value" }];
    const form = { querySelectorAll: () => inputs } as unknown as HTMLFormElement;
    hidePasswordFields(form);
    expect(inputs.map(input => input.type)).toEqual(["password", "password"]);
    expect(inputs.map(input => input.value)).toEqual(["unchanged-secret", "same-value"]);
  });

  it("renders an accessible toggle connected to the password input", () => {
    const markup = renderToStaticMarkup(createElement(PasswordField, { label: "Password", name: "password" }));
    const inputId = markup.match(/<input[^>]*id="([^"]+)"/)?.[1];

    expect(inputId).toBeTruthy();
    expect(markup).toContain(`aria-controls="${inputId}"`);
    expect(markup).toContain('aria-pressed="false"');
    expect(markup).toContain('aria-label="نمایش گذرواژه"');
    expect(markup).toContain('type="password"');
  });
});
