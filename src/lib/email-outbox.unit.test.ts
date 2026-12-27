import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createEmailSender } from "./identity/email-sender";
import { clearOutbox } from "../../scripts/mail-clear";
import { tailOutbox } from "../../scripts/mail-tail";
import { register } from "../../instrumentation";

const tempDirectories: string[] = [];
async function temporaryOutbox() {
  const directory = await mkdtemp(join(tmpdir(), "cafehub-mail-test-"));
  tempDirectories.push(directory);
  return join(directory, "dev-mail", "outbox.jsonl");
}
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await Promise.all(tempDirectories.splice(0).map(directory => rm(directory, { recursive: true, force: true })));
});

describe("development email outbox", () => {
  it("writes one JSON line per development message with full links while keeping console links redacted", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("CAFEHUB_BASE_URL", "http://localhost:3000");
    const outboxPath = await temporaryOutbox();
    const logger = vi.spyOn(console, "info").mockImplementation(() => undefined);
    const sender = createEmailSender({ outboxPath, env: { NODE_ENV: "development", CAFEHUB_BASE_URL: "http://localhost:3000" } });
    const messages = [
      { email: "verify@example.test", name: "Verify", token: "verify-token-012345678901234567890123" },
      { email: "reset@example.test", name: "Reset", token: "reset-token-012345678901234567890123" },
      { email: "delete@example.test", name: "Delete", token: "delete-token-012345678901234567890123" },
    ];

    await sender.sendVerification(messages[0]);
    await sender.sendPasswordReset(messages[1]);
    await sender.sendAccountDeletion(messages[2]);
    await sender.sendApplicationDecision({ email: "owner@example.test", name: "Owner", requestedRole: "CAFE_OWNER", decision: "REJECTED", reason: "The submitted details need review." });

    const lines = (await readFile(outboxPath, "utf8")).trim().split(/\r?\n/);
    const entries = lines.map(line => JSON.parse(line) as { timestamp: string; recipient: string; subject: string; purpose: string; link: string });
    expect(entries).toHaveLength(4);
    expect(entries.map(entry => entry.purpose)).toEqual(["verify-email", "password-reset", "delete-account", "application-review"]);
    expect(entries.map(entry => entry.recipient)).toEqual([...messages.map(message => message.email), "owner@example.test"]);
    expect(entries.slice(0, messages.length).every((entry, index) => entry.link.endsWith(`token=${messages[index].token}`))).toBe(true);
    expect(entries.every(entry => Number.isFinite(Date.parse(entry.timestamp)) && new Date(entry.timestamp).toISOString() === entry.timestamp)).toBe(true);

    const consoleOutput = JSON.stringify(logger.mock.calls);
    expect(logger).toHaveBeenCalledTimes(4);
    expect(entries[3]).toMatchObject({ recipient: "owner@example.test", link: "http://localhost:3000/approval-status", body: expect.stringContaining("The submitted details need review.") });
    expect(messages.every(message => !consoleOutput.includes(message.token))).toBe(true);
    expect(messages.every(message => consoleOutput.includes(`[REDACTED:${message.token.slice(-6)}]`))).toBe(true);
  });

  it("never writes in production and rejects outbox mode in production", async () => {
    const outboxPath = await temporaryOutbox();
    const sender = createEmailSender({ outboxPath, env: { NODE_ENV: "production" } });
    await expect(sender.sendVerification({ email: "user@example.test", name: "User", token: "fake-token" })).rejects.toThrow(/Production cannot send identity email/);
    await expect(readFile(outboxPath, "utf8")).rejects.toMatchObject({ code: "ENOENT" });

    expect(() => createEmailSender({ outboxPath, env: { NODE_ENV: "production", EMAIL_SENDER_MODE: "outbox" } })).toThrow(/development-only/);
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("NEXT_PHASE", "phase-test");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("EMAIL_SENDER_MODE", "outbox");
    await expect(register()).rejects.toThrow(/development-only/);
  });

  it("accepts EMAIL_SENDER_MODE=outbox in development", async () => {
    const outboxPath = await temporaryOutbox();
    vi.spyOn(console, "info").mockImplementation(() => undefined);
    const sender = createEmailSender({ outboxPath, env: { NODE_ENV: "development", EMAIL_SENDER_MODE: "outbox" } });
    await sender.sendAccountDeletion({ email: "delete@example.test", name: "Delete", token: "fake-outbox-token" });
    expect((await readFile(outboxPath, "utf8")).trim().split(/\r?\n/)).toHaveLength(1);
  });

  it("refuses an unknown sender mode at startup", async () => {
    expect(() => createEmailSender({ env: { NODE_ENV: "development", EMAIL_SENDER_MODE: "smtp" } })).toThrow(/EMAIL_SENDER_MODE/);
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("NEXT_PHASE", "phase-test");
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("EMAIL_SENDER_MODE", "unknown");
    await expect(register()).rejects.toThrow(/EMAIL_SENDER_MODE/);
  });

  it("tail prints only the newest five entries with token suffixes redacted", async () => {
    const outboxPath = await temporaryOutbox();
    await mkdir(dirname(outboxPath), { recursive: true });
    const tokens = Array.from({ length: 6 }, (_, index) => `tail-test-token-${index}-0123456789`);
    const entries = tokens.map((token, index) => JSON.stringify({ timestamp: `2026-12-26T00:00:0${index}.000Z`, recipient: `user${index}@example.test`, subject: "Test", purpose: "verify-email", link: `http://localhost:3000/verify-email?token=${token}` }));
    await writeFile(outboxPath, `${entries.join("\n")}\n`, "utf8");
    const output: string[] = [];

    await tailOutbox(outboxPath, line => output.push(line));

    const printed = output.join("\n");
    expect(output).toHaveLength(5);
    expect(tokens.slice(1).every(token => !printed.includes(token))).toBe(true);
    expect(printed).toContain(`[REDACTED:${tokens[5].slice(-6)}]`);
    expect(printed).not.toContain(tokens[5]);
  });

  it("clears an injected outbox file", async () => {
    const outboxPath = await temporaryOutbox();
    await mkdir(dirname(outboxPath), { recursive: true });
    await writeFile(outboxPath, "test content\n", "utf8");
    await clearOutbox(outboxPath);
    expect(await readFile(outboxPath, "utf8")).toBe("");
  });
});
