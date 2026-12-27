import { appendFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { assertEmailSenderMode, type EmailSenderEnvironment } from "../environment";

export type IdentityEmail = { email: string; name: string; token: string };
export type ApplicationDecisionEmail = { email: string; name: string; requestedRole: "CUSTOMER" | "CAFE_OWNER"; decision: "APPROVED" | "REJECTED"; reason?: string };

export interface EmailSender {
  sendVerification(message: IdentityEmail): Promise<void>;
  sendPasswordReset(message: IdentityEmail): Promise<void>;
  sendAccountDeletion(message: IdentityEmail): Promise<void>;
  sendApplicationDecision(message: ApplicationDecisionEmail): Promise<void>;
}

function redactedLink(path: string, token: string) {
  const base = (process.env.CAFEHUB_BASE_URL || "http://localhost:3000").replace(/\/$/, "");
  return `${base}/${path}?token=[REDACTED:${token.slice(-6)}]`;
}

const developmentEmailSender: EmailSender = {
  async sendVerification(message) {
    console.info("[CaféHub development email] Verify email", { to: message.email, name: message.name, link: redactedLink("verify-email", message.token) });
  },
  async sendPasswordReset(message) {
    console.info("[CaféHub development email] Reset password", { to: message.email, name: message.name, link: redactedLink("reset-password", message.token) });
  },
  async sendAccountDeletion(message) {
    console.info("[CaféHub development email] Confirm account deletion", { to: message.email, name: message.name, link: redactedLink("delete-account/confirm", message.token) });
  },
  async sendApplicationDecision(message) {
    console.info("[CaféHub development email] Account application decision", { to: message.email, decision: message.decision, requestedRole: message.requestedRole });
  },
};

const testEmailSender: EmailSender = { sendVerification: async () => {}, sendPasswordReset: async () => {}, sendAccountDeletion: async () => {}, sendApplicationDecision: async () => {} };

type OutboxPurpose = "verify-email" | "password-reset" | "delete-account" | "application-review";
type OutboxEntry = { timestamp: string; recipient: string; subject: string; purpose: OutboxPurpose; link: string; body?: string };
type FileOutboxOptions = { outboxPath?: string; env?: EmailSenderEnvironment; now?: () => Date };

function fullLink(path: string, token: string, env: EmailSenderEnvironment) {
  const base = (env.CAFEHUB_BASE_URL || "http://localhost:3000").replace(/\/$/, "");
  return `${base}/${path}?token=${encodeURIComponent(token)}`;
}

export class FileOutboxEmailSender implements EmailSender {
  private readonly outboxPath: string;
  private readonly env: EmailSenderEnvironment;
  private readonly now: () => Date;

  constructor(options: FileOutboxOptions = {}) {
    this.env = options.env ?? process.env;
    assertEmailSenderMode(this.env);
    if (this.env.NODE_ENV !== "development") throw new Error("FileOutboxEmailSender is development-only.");
    this.outboxPath = options.outboxPath ?? join(process.cwd(), "dev-mail", "outbox.jsonl");
    this.now = options.now ?? (() => new Date());
  }

  private async write(message: IdentityEmail, purpose: OutboxPurpose, subject: string, path: string, sendToConsole: () => Promise<void>) {
    const entry: OutboxEntry = {
      timestamp: this.now().toISOString(),
      recipient: message.email,
      subject,
      purpose,
      link: fullLink(path, message.token, this.env),
    };
    await mkdir(dirname(this.outboxPath), { recursive: true });
    await appendFile(this.outboxPath, `${JSON.stringify(entry)}\n`, { encoding: "utf8", mode: 0o600 });
    await sendToConsole();
  }

  sendVerification(message: IdentityEmail) {
    return this.write(message, "verify-email", "Verify your CafeHub email", "verify-email", () => developmentEmailSender.sendVerification(message));
  }

  sendPasswordReset(message: IdentityEmail) {
    return this.write(message, "password-reset", "Reset your CafeHub password", "reset-password", () => developmentEmailSender.sendPasswordReset(message));
  }

  sendAccountDeletion(message: IdentityEmail) {
    return this.write(message, "delete-account", "Confirm account deletion", "delete-account/confirm", () => developmentEmailSender.sendAccountDeletion(message));
  }

  async sendApplicationDecision(message: ApplicationDecisionEmail) {
    const body = message.decision === "APPROVED"
      ? `Your ${message.requestedRole === "CAFE_OWNER" ? "café owner" : "customer"} request was approved.`
      : `Your ${message.requestedRole === "CAFE_OWNER" ? "café owner" : "customer"} request was rejected.${message.reason ? ` Reason: ${message.reason}` : ""}`;
    const entry: OutboxEntry = {
      timestamp: this.now().toISOString(),
      recipient: message.email,
      subject: message.decision === "APPROVED" ? "CaféHub account approved" : "CaféHub account request update",
      purpose: "application-review",
      link: `${(this.env.CAFEHUB_BASE_URL || "http://localhost:3000").replace(/\/$/, "")}/approval-status`,
      body,
    };
    await mkdir(dirname(this.outboxPath), { recursive: true });
    await appendFile(this.outboxPath, `${JSON.stringify(entry)}\n`, { encoding: "utf8", mode: 0o600 });
    await developmentEmailSender.sendApplicationDecision(message);
  }
}

export function createEmailSender(options: { outboxPath?: string; env?: EmailSenderEnvironment } = {}): EmailSender {
  const env = options.env ?? process.env;
  assertEmailSenderMode(env);
  if (env.NODE_ENV === "production") {
    const unavailable = async () => { throw new Error("Production cannot send identity email until a production EmailSender is implemented and configured."); };
    return { sendVerification: unavailable, sendPasswordReset: unavailable, sendAccountDeletion: unavailable, sendApplicationDecision: unavailable };
  }
  return env.NODE_ENV === "development" ? new FileOutboxEmailSender({ outboxPath: options.outboxPath, env }) : testEmailSender;
}
