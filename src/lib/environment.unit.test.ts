import { afterEach, describe, expect, it, vi } from "vitest";
import { validateSeedEnvironment, assertProductionEmailSender, requireTestDatabase } from "./environment";
afterEach(() => vi.unstubAllEnvs());
describe("Stage A configuration guards", () => {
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
