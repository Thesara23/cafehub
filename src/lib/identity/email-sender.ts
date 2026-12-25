export type IdentityEmail = { email: string; name: string; token: string };

export interface EmailSender {
  sendVerification(message: IdentityEmail): Promise<void>;
  sendPasswordReset(message: IdentityEmail): Promise<void>;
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
};

const testEmailSender: EmailSender = { sendVerification: async () => {}, sendPasswordReset: async () => {} };

export function createEmailSender(): EmailSender {
  if (process.env.NODE_ENV === "production") {
    const unavailable = async () => { throw new Error("Production cannot send identity email until a production EmailSender is implemented and configured."); };
    return { sendVerification: unavailable, sendPasswordReset: unavailable };
  }
  return process.env.NODE_ENV === "development" ? developmentEmailSender : testEmailSender;
}
