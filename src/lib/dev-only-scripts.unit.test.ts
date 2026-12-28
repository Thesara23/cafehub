import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

const commands = [
  { args: ["scripts/create-owner-dev.mjs"], message: "db:create-owner is development-only." },
  { args: ["scripts/grant-admin-dev.mjs"], message: "db:grant-admin is development-only." },
  { args: ["scripts/mail-clear.ts"], message: "mail:clear is development-only." },
  { args: ["scripts/mail-tail.ts"], message: "mail:tail is development-only." },
];

describe("development-only command guards", () => {
  it.each(commands)("refuses production invocation of $message", ({ args, message }) => {
    const result = spawnSync(process.execPath, args, { cwd: process.cwd(), env: { ...process.env, NODE_ENV: "production" }, encoding: "utf8", timeout: 10_000, windowsHide: true });
    expect(result.error).toBeUndefined();
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain(message);
  });
});
