import { createHash } from "node:crypto";
const exampleMarker = /replace|example|placeholder|your[_ -]|set-a-unique/i;
export function assertProductionEmailSender() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Production cannot start until a production EmailSender is implemented and configured.");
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
