import { afterEach, describe, expect, it, vi } from "vitest";
import { validateSeedEnvironment, assertProductionEmailSender, requireTestDatabase, googleIdTokenVerifyMode } from "./environment";
import { register } from "../../instrumentation";
afterEach(() => vi.unstubAllEnvs());
describe("Stage A configuration guards", () => {
  it("defaults Google ID-token verification to tokeninfo", () => expect(googleIdTokenVerifyMode({})).toBe("tokeninfo"));
  it.each(["tokeninfo", "jwks"]) ("accepts Google ID-token verification mode %s", value => expect(googleIdTokenVerifyMode({ GOOGLE_ID_TOKEN_VERIFY_MODE: value })).toBe(value));
  it.each(["", "disabled", "JWKS", "token-info"]) ("rejects invalid Google ID-token verification mode %j", value => expect(() => googleIdTokenVerifyMode({ GOOGLE_ID_TOKEN_VERIFY_MODE: value })).toThrow(/GOOGLE_ID_TOKEN_VERIFY_MODE/));
  it("refuses Node.js startup when the Google ID-token verification mode is invalid", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs"); vi.stubEnv("NEXT_PHASE", "phase-test"); vi.stubEnv("GOOGLE_ID_TOKEN_VERIFY_MODE", "invalid");
    await expect(register()).rejects.toThrow(/GOOGLE_ID_TOKEN_VERIFY_MODE/);
  });
  it.each(["postgresql://localhost/cafehub_test", "postgresql://localhost/cafehub_test_run"]) ("accepts isolated test target %#", value => expect(() => requireTestDatabase(value)).not.toThrow());
  it("refuses production while the production email sender is unavailable", () => { vi.stubEnv("NODE_ENV", "production"); expect(() => assertProductionEmailSender()).toThrow(/production EmailSender/); });
  it.each([undefined, "postgresql://localhost/cafehub", "postgresql://remote/cafehub_test_run"])("refuses unsafe test target %#", value => expect(() => requireTestDatabase(value)).toThrow());
  it("refuses production seed", () => {
    vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("DATABASE_URL", "postgresql://localhost/cafehub_test_run");
    expect(() => validateSeedEnvironment()).toThrow();
  });
  it("refuses non-development seed target", () => {
    vi.stubEnv("NODE_ENV", "development"); vi.stubEnv("DATABASE_URL", "postgresql://localhost/cafehub");
    expect(() => validateSeedEnvironment()).toThrow();
  });
  it("refuses example seed password", () => {
    vi.stubEnv("NODE_ENV", "development"); vi.stubEnv("DATABASE_URL", "postgresql://localhost/cafehub_test_run");
    vi.stubEnv("CAFEHUB_SEED_PASSWORD", "set-a-unique-development-password-of-at-least-12-characters");
    expect(() => validateSeedEnvironment()).toThrow();
  });
});
