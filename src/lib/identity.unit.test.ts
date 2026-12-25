import { afterEach, describe, expect, it, vi } from "vitest";
import { createEmailSender } from "./identity/email-sender";
import { assertProductionEmailSender } from "./environment";

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe("identity email delivery boundary", () => {
  it("logs a development email with the token redacted to its final six characters", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("CAFEHUB_BASE_URL", "http://localhost:3000");
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const token = "0123456789abcdefghijklmnopqrstuvwxyzABCDEF";
    await createEmailSender().sendVerification({ email: "person@test.invalid", name: "Person", token });
    const output = JSON.stringify(info.mock.calls);
    expect(output).toContain("[REDACTED:ABCDEF]");
    expect(output).not.toContain(token);
  });

  it("does not log identity messages outside development", async () => {
    vi.stubEnv("NODE_ENV", "test");
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    await createEmailSender().sendPasswordReset({ email: "person@test.invalid", name: "Person", token: "opaque-test-token" });
    expect(info).not.toHaveBeenCalled();
  });

  it("refuses production while no production provider is implemented", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(() => assertProductionEmailSender()).toThrow(/production EmailSender/);
  });
});
