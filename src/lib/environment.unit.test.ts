import { afterEach, describe, expect, it, vi } from "vitest";
import {
  validateSeedEnvironment,
  assertProductionEmailSender,
  assertEmailSenderMode,
  assertPaymentProviderConfig,
  assertProductionRequiredSecrets,
  assertProductionSeedDisabled,
  assertStorageConfig,
  requireTestDatabase,
  googleIdTokenVerifyMode,
} from "./environment";
import { register } from "../../instrumentation";
afterEach(() => vi.unstubAllEnvs());
function productionRuntime() {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NEXT_RUNTIME", "nodejs");
  vi.stubEnv("NEXT_PHASE", "phase-test");
  vi.stubEnv("STORAGE_PROVIDER", "s3");
  vi.stubEnv("S3_ENDPOINT", "https://storage.test.invalid");
  vi.stubEnv("S3_REGION", "test-1");
  vi.stubEnv("S3_BUCKET", "cafehub-test");
  vi.stubEnv("S3_ACCESS_KEY_ID", "test-access-key");
  vi.stubEnv("S3_SECRET_ACCESS_KEY", "test-secret-key");
  vi.stubEnv("CAFEHUB_IDENTITY_ENCRYPTION_KEY", Buffer.alloc(32, 7).toString("base64"));
  vi.stubEnv("PAYMENT_PROVIDER", "");
  vi.stubEnv("CAFEHUB_RUN_DEV_SEED", "");
  delete process.env.EMAIL_SENDER_MODE;
}
describe("Stage A configuration guards", () => {
  it("defaults Google ID-token verification to tokeninfo", () => expect(googleIdTokenVerifyMode({})).toBe("tokeninfo"));
  it.each(["tokeninfo", "jwks"]) ("accepts Google ID-token verification mode %s", value => expect(googleIdTokenVerifyMode({ GOOGLE_ID_TOKEN_VERIFY_MODE: value })).toBe(value));
  it.each(["", "disabled", "JWKS", "token-info"]) ("rejects invalid Google ID-token verification mode %j", value => expect(() => googleIdTokenVerifyMode({ GOOGLE_ID_TOKEN_VERIFY_MODE: value })).toThrow(/GOOGLE_ID_TOKEN_VERIFY_MODE/));
  it("refuses Node.js startup when the Google ID-token verification mode is invalid", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs"); vi.stubEnv("NEXT_PHASE", "phase-test"); vi.stubEnv("GOOGLE_ID_TOKEN_VERIFY_MODE", "invalid");
    await expect(register()).rejects.toThrow(/GOOGLE_ID_TOKEN_VERIFY_MODE/);
  });
  it("skips production-only environment reads during the build phase", async () => {
    vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("NEXT_RUNTIME", "nodejs"); vi.stubEnv("NEXT_PHASE", "phase-production-build");
    await expect(register()).resolves.toBeUndefined();
  });
  it.each(["postgresql://localhost/cafehub_test", "postgresql://localhost/cafehub_test_run"]) ("accepts isolated test target %#", value => expect(() => requireTestDatabase(value)).not.toThrow());
  it("refuses production while the production email sender is unavailable", () => { vi.stubEnv("NODE_ENV", "production"); expect(() => assertProductionEmailSender()).toThrow(/production EmailSender/); });
  it("refuses local storage in production", () => expect(() => assertStorageConfig({ NODE_ENV: "production", STORAGE_PROVIDER: "local" })).toThrow(/Production storage must use S3/));
  it("refuses the development email sender in production", () => expect(() => assertEmailSenderMode({ NODE_ENV: "production", EMAIL_SENDER_MODE: "outbox" })).toThrow(/development-only/));
  it("allows missing online provider only for the cash-at-counter fallback", () => expect(assertPaymentProviderConfig({ NODE_ENV: "production" })).toBeUndefined());
  it("refuses mock or unimplemented payment providers in production", () => {
    expect(() => assertPaymentProviderConfig({ NODE_ENV: "production", PAYMENT_PROVIDER: "mock" })).toThrow(/cannot use PAYMENT_PROVIDER=mock/);
    expect(() => assertPaymentProviderConfig({ NODE_ENV: "production", PAYMENT_PROVIDER: "stripe" })).toThrow(/No production payment adapter/);
  });
  it("refuses a missing or example-valued production encryption secret", () => {
    expect(() => assertProductionRequiredSecrets({ NODE_ENV: "production" })).toThrow(/CAFEHUB_IDENTITY_ENCRYPTION_KEY/);
    expect(() => assertProductionRequiredSecrets({ NODE_ENV: "production", CAFEHUB_IDENTITY_ENCRYPTION_KEY: "replace-with-example-secret" })).toThrow(/CAFEHUB_IDENTITY_ENCRYPTION_KEY/);
  });
  it("refuses missing or example-valued S3 production secrets", () => {
    const key = Buffer.alloc(32, 7).toString("base64");
    expect(() => assertProductionRequiredSecrets({ NODE_ENV: "production", CAFEHUB_IDENTITY_ENCRYPTION_KEY: key, STORAGE_PROVIDER: "s3" })).toThrow(/S3_ACCESS_KEY_ID/);
    expect(() => assertProductionRequiredSecrets({ NODE_ENV: "production", CAFEHUB_IDENTITY_ENCRYPTION_KEY: key, STORAGE_PROVIDER: "s3", S3_ACCESS_KEY_ID: "example-access-key", S3_SECRET_ACCESS_KEY: "configured" })).toThrow(/S3_ACCESS_KEY_ID/);
  });
  it("refuses a development seed opt-in in production", () => expect(() => assertProductionSeedDisabled({ NODE_ENV: "production", CAFEHUB_RUN_DEV_SEED: "true" })).toThrow(/Development seed is disabled/));
  it("wires production storage, payment, secrets, seed, and email guards into server startup", async () => {
    productionRuntime(); vi.stubEnv("STORAGE_PROVIDER", "local");
    await expect(register()).rejects.toThrow(/Production storage must use S3/);
    productionRuntime(); vi.stubEnv("PAYMENT_PROVIDER", "mock");
    await expect(register()).rejects.toThrow(/cannot use PAYMENT_PROVIDER=mock/);
    productionRuntime(); vi.stubEnv("CAFEHUB_IDENTITY_ENCRYPTION_KEY", "example-placeholder");
    await expect(register()).rejects.toThrow(/CAFEHUB_IDENTITY_ENCRYPTION_KEY/);
    productionRuntime(); vi.stubEnv("CAFEHUB_RUN_DEV_SEED", "true");
    await expect(register()).rejects.toThrow(/Development seed is disabled/);
    productionRuntime();
    await expect(register()).rejects.toThrow(/production EmailSender/);
  });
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
