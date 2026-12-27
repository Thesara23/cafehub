import { createEmailSender, type EmailSender } from "@/lib/identity/email-sender";
import { accountApprovalRepository } from "./repository";

export class AccountApprovalError extends Error {
  constructor(public readonly code: "INVALID_DECISION" | "REASON_REQUIRED" | "APPLICATION_NOT_FOUND" | "APPLICATION_ALREADY_DECIDED") { super(code); }
}

export function createAccountApprovalService(options: { emailSender?: EmailSender } = {}) {
  const emailSender = options.emailSender ?? createEmailSender();

  return {
    status(userId: string) {
      return accountApprovalRepository.status(userId);
    },

    async hasApprovedRole(userId: string, requestedRole: "CUSTOMER" | "CAFE_OWNER") {
      return Boolean(await accountApprovalRepository.hasApprovedRole(userId, requestedRole));
    },

    requestedRole(userId: string) {
      return accountApprovalRepository.requestedRole(userId);
    },

    listPending() {
      return accountApprovalRepository.listPending();
    },

    async decide(actorId: string, applicationId: string, decisionInput: unknown, reasonInput?: unknown) {
      if (decisionInput !== "APPROVED" && decisionInput !== "REJECTED") throw new AccountApprovalError("INVALID_DECISION");
      const reason = typeof reasonInput === "string" ? reasonInput.trim() : "";
      if (decisionInput === "REJECTED" && (reason.length < 10 || reason.length > 1000)) throw new AccountApprovalError("REASON_REQUIRED");
      if (decisionInput === "APPROVED" && reason.length > 1000) throw new AccountApprovalError("REASON_REQUIRED");
      let result;
      try {
        result = await accountApprovalRepository.decide(actorId, applicationId, decisionInput, reason || undefined);
      } catch (error) {
        if (error instanceof Error && error.message === "APPLICATION_ALREADY_DECIDED") throw new AccountApprovalError("APPLICATION_ALREADY_DECIDED");
        throw error;
      }
      if (!result) throw new AccountApprovalError("APPLICATION_NOT_FOUND");
      await emailSender.sendApplicationDecision({ email: result.user.email, name: result.user.name, requestedRole: result.requestedRole, decision: result.decision, reason: result.reason });
      return result;
    },
  };
}

export const accountApprovalService = createAccountApprovalService();
