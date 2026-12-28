import { createHash } from "node:crypto";
const exampleMarker = /replace|example|placeholder|your[_ -]|set-a-unique/i;
export type GoogleIdTokenVerifyMode = "tokeninfo" | "jwks";
type GoogleIdTokenVerifyEnvironment = Record<string, string | undefined>;
export function googleIdTokenVerifyMode(env: GoogleIdTokenVerifyEnvironment = process.env): GoogleIdTokenVerifyMode {
  const configured = env.GOOGLE_ID_TOKEN_VERIFY_MODE;
  const mode = configured === undefined ? "tokeninfo" : configured.trim();
  if (mode !== "tokeninfo" && mode !== "jwks") {
    throw new Error("GOOGLE_ID_TOKEN_VERIFY_MODE must be either tokeninfo or jwks.");
  }
  return mode;
}
export function assertGoogleIdTokenVerifyMode(env: GoogleIdTokenVerifyEnvironment = process.env): GoogleIdTokenVerifyMode {
  return googleIdTokenVerifyMode(env);
}
export type EmailSenderEnvironment = Record<string, string | undefined>;
export function assertEmailSenderMode(env: EmailSenderEnvironment = process.env) {
  const mode = env.EMAIL_SENDER_MODE;
  if (mode === undefined) return undefined;
  if (mode !== "outbox") throw new Error("EMAIL_SENDER_MODE must be unset or outbox.");
  if (env.NODE_ENV === "production") throw new Error("EMAIL_SENDER_MODE=outbox is development-only.");
  return mode;
}
export function assertProductionEmailSender(env: EmailSenderEnvironment = process.env) {
  if (env.NODE_ENV === "production") {
    throw new Error("Production cannot start until a production EmailSender is implemented and configured.");
  }
}
export type StorageProvider = "local" | "s3";
export type StorageEnvironment = Record<string, string | undefined>;
export function assertStorageConfig(env: StorageEnvironment = process.env): StorageProvider {
  const provider = env.STORAGE_PROVIDER ?? (env.NODE_ENV === "production" ? undefined : "local");
  if (provider !== "local" && provider !== "s3") throw new Error("STORAGE_PROVIDER must be set to local or s3.");
  if (provider === "local" && env.NODE_ENV === "production") throw new Error("Production storage must use S3.");
  if (provider === "s3") {
    const required = ["S3_ENDPOINT", "S3_REGION", "S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"] as const;
    if (required.some(name => !env[name]?.trim())) throw new Error("S3 storage requires S3_ENDPOINT, S3_REGION, S3_BUCKET, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY.");
    let endpoint: URL;
    try { endpoint = new URL(env.S3_ENDPOINT!); }
    catch { throw new Error("S3_ENDPOINT must be a valid HTTP(S) URL without embedded credentials."); }
    if (!/^https?:$/.test(endpoint.protocol) || endpoint.username || endpoint.password || endpoint.search || endpoint.hash) throw new Error("S3_ENDPOINT must be an HTTP(S) URL without embedded credentials or query values.");
    if (env.NODE_ENV === "production" && endpoint.protocol !== "https:") throw new Error("Production S3_ENDPOINT must use HTTPS.");
  }
  return provider;
}

export type ProductionEnvironment = Record<string, string | undefined>;
const isExampleValue = (value: string | undefined) => !value?.trim() || exampleMarker.test(value) || /^(change.?me|todo|dummy|fake)$/i.test(value.trim());

export function assertPaymentProviderConfig(env: ProductionEnvironment = process.env) {
  const provider = env.PAYMENT_PROVIDER?.trim();
  if (env.NODE_ENV === "production") {
    if (!provider) return undefined; // Checkout is restricted to cash-at-counter at cafés with pickup enabled.
    if (provider === "mock") throw new Error("Production cannot use PAYMENT_PROVIDER=mock.");
    throw new Error("No production payment adapter is implemented for PAYMENT_PROVIDER.");
  }
  if (provider && provider !== "mock") throw new Error("PAYMENT_PROVIDER is unsupported until a payment adapter is implemented.");
  return provider;
}

export function assertProductionRequiredSecrets(env: ProductionEnvironment = process.env) {
  if (env.NODE_ENV !== "production") return;
  const encryptionKey = env.CAFEHUB_IDENTITY_ENCRYPTION_KEY;
  if (isExampleValue(encryptionKey) || Buffer.from(encryptionKey!, "base64").length !== 32) {
    throw new Error("Production requires a non-example 32-byte CAFEHUB_IDENTITY_ENCRYPTION_KEY.");
  }
  if (env.STORAGE_PROVIDER === "s3") {
    for (const name of ["S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"] as const) {
      if (isExampleValue(env[name])) throw new Error(`Production requires a non-example ${name}.`);
    }
  }
}

export function assertProductionSeedDisabled(env: ProductionEnvironment = process.env) {
  if (env.NODE_ENV === "production" && /^(1|true|yes)$/i.test(env.CAFEHUB_RUN_DEV_SEED?.trim() ?? "")) {
    throw new Error("Development seed is disabled in production.");
  }
}
export function requireTestDatabase(value = process.env.DATABASE_URL) {
  if (!value) throw new Error("A disposable test DATABASE_URL is required.");
  const url = new URL(value);
  if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
      !/^cafehub_test(?:_[a-z0-9_]+)?$/.test(url.pathname.slice(1))) {
    throw new Error("DATABASE_URL must target a local cafehub_test database.");
  }
  return value;
}
export function validateSeedEnvironment() {
  const url = new URL(process.env.DATABASE_URL || "postgresql://invalid/invalid");
  if (process.env.NODE_ENV === "production" ||
      !/^cafehub_(dev|test)(_[a-z0-9_]+)?$/.test(url.pathname.slice(1)) ||
      !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
    throw new Error("Development seed requires a local cafehub_dev or cafehub_test database.");
  }
  const password = process.env.CAFEHUB_SEED_PASSWORD;
  if (!password || password.length < 12 || exampleMarker.test(password) ||
      createHash("sha256").update(password).digest("hex") === "a3d4dd0e1e471e2e58be01e17414cc809f2a43a71308e7e70d7b92c650640cf7") {
    throw new Error("CAFEHUB_SEED_PASSWORD must be unique and not an example.");
  }
  return password;
}
