import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import nextEnv from "@next/env";
const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());
const value = process.env.TEST_DATABASE_URL;
if (!value) throw new Error("TEST_DATABASE_URL must target a disposable local cafehub_test_ database.");
const url = new URL(value);
if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) || !/^cafehub_test(?:_[a-z0-9_]+)?$/.test(url.pathname.slice(1))) throw new Error("Refusing non-test database.");
process.env.DATABASE_URL = value;
process.env.CAFEHUB_SEED_PASSWORD = randomBytes(24).toString("base64url");
function run(command) {
  const result = spawnSync(command, { shell: true, env: process.env, stdio: "inherit" });
  if (result.error || result.signal) {
    console.error("Could not complete the integration command.");
    process.exit(1);
  }
  if (result.status !== 0) process.exit(result.status ?? 1);
}
if (process.argv.includes("--schema-only")) {
  console.log("BLOCKED HISTORY FALLBACK: schema push; this is NOT migrate deploy verification.");
  run("npx --no-install prisma db push --force-reset --accept-data-loss --skip-generate");
} else {
  run("npx --no-install prisma migrate reset --force --skip-seed --skip-generate");
}
run("npx --no-install prisma generate");
run("npx --no-install vitest run --config vitest.integration.config.ts");
