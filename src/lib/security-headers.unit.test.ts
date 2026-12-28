import { describe, expect, it } from "vitest";
import { nonceContentSecurityPolicy, securityHeaders } from "./security-headers";
import nextConfig from "../../next.config";

describe("security headers", () => {
  it("sets CSP directives, safe content/referrer headers, and no HSTS in development", () => {
    const headers = Object.fromEntries(securityHeaders(false).map(({ key, value }) => [key, value]));
    expect(headers["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
    expect(headers["Content-Security-Policy"]).toContain("img-src 'self' data: blob:");
    expect(headers["Content-Security-Policy"]).toContain("https://accounts.google.com");
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["Strict-Transport-Security"]).toBeUndefined();
  });

  it("adds HSTS only in production and uses a per-request script nonce", () => {
    expect(Object.fromEntries(securityHeaders(true).map(({ key, value }) => [key, value]))["Strict-Transport-Security"]).toContain("max-age=");
    const policy = nonceContentSecurityPolicy("test-nonce", false);
    expect(policy).toContain("'nonce-test-nonce'");
    expect(policy).toContain("frame-ancestors 'none'");
  });

  it("allows eval and localhost websockets only outside production", () => {
    const development = nonceContentSecurityPolicy("dev-nonce", true);
    const production = nonceContentSecurityPolicy("prod-nonce", false);

    expect(development).toContain("'unsafe-eval'");
    expect(development).toContain("ws://localhost:*");
    expect(production).not.toContain("'unsafe-eval'");
    expect(production).not.toContain("ws://localhost:*");
  });

  it("exports the security headers from the Next.js config", async () => {
    const routes = await nextConfig.headers?.();
    const headers = Object.fromEntries((routes?.[0]?.headers ?? []).map(({ key, value }) => [key, value]));
    expect(headers["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
  });
});
