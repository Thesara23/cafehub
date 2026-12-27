import { randomBytes } from "node:crypto";
import { identityRepository } from "./repository";
import type { RequestedAccountRole } from "@prisma/client";
import { createEmailSender, type EmailSender } from "./email-sender";
import { hashOpaqueToken, hashPassword, isStrongPassword, newOpaqueToken, verifyPassword } from "./crypto";

const RESET_TTL_MS = 30 * 60 * 1000;
const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export class IdentityError extends Error {
  constructor(public readonly code: "WEAK_PASSWORD" | "INVALID_CREDENTIALS" | "SESSION_CHANGED" | "DUPLICATE_EMAIL" | "INVALID_REQUESTED_ROLE") {
    super(code);
  }
}

function uniqueConstraint(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

export function createIdentityService(options: {
  repository?: typeof identityRepository;
  emailSender?: EmailSender;
  now?: () => Date;
} = {}) {
  const repository = options.repository ?? identityRepository;
  const emailSender = options.emailSender ?? createEmailSender();
  const now = options.now ?? (() => new Date());

  return {
    async register(input: { name: string; email: string; password: string; requestedRole: RequestedAccountRole }) {
      if (input.requestedRole !== "CUSTOMER" && input.requestedRole !== "CAFE_OWNER") throw new IdentityError("INVALID_REQUESTED_ROLE");
      if (!isStrongPassword(input.password)) throw new IdentityError("WEAK_PASSWORD");
      const email = input.email.trim().toLowerCase();
      const passwordHash = await hashPassword(input.password);
      let user;
      try {
        user = await repository.createUser({ name: input.name.trim(), email, passwordHash, requestedRole: input.requestedRole });
      } catch (error) {
        if (uniqueConstraint(error)) throw new IdentityError("DUPLICATE_EMAIL");
        throw error;
      }
      const token = newOpaqueToken();
      const issuedAt = now();
      await repository.issueEmailVerification(user.id, hashOpaqueToken(token), new Date(issuedAt.getTime() + VERIFICATION_TTL_MS), issuedAt);
      await emailSender.sendVerification({ email: user.email, name: user.name, token });
      return user;
    },

    async login(emailInput: string, password: string) {
      const email = emailInput.trim().toLowerCase();
      const user = await repository.findUserByEmail(email);
      const verified = await verifyPassword(password, user?.passwordHash ?? null);
      if (!user?.passwordHash || !verified || user.suspendedAt) return null;
      if (user.passwordHash.startsWith("$2")) {
        const passwordHash = await hashPassword(password);
        await repository.upgradePasswordHash(user.id, user.passwordHash, passwordHash);
      }
      return { id: user.id, name: user.name, email: user.email, emailVerifiedAt: user.emailVerifiedAt, platformRole: user.platformRole, approvalStatus: user.approvalStatus };
    },

    async createSession(userId: string) {
      const token = newOpaqueToken();
      const created = await repository.createSession(userId, hashOpaqueToken(token), new Date(now().getTime() + SESSION_TTL_MS));
      if (!created) throw new IdentityError("INVALID_CREDENTIALS");
      return token;
    },

    async currentSession(token: string) {
      const session = await repository.findSession(hashOpaqueToken(token));
      if (!session || session.revokedAt || session.expiresAt <= now() || session.sessionVersion !== session.user.sessionVersion) return null;
      const { id, name, email, emailVerifiedAt, platformRole, approvalStatus } = session.user;
      return { id, name, email, emailVerifiedAt, platformRole, approvalStatus };
    },

    async revokeAllSessions(userId: string) {
      await repository.revokeAllSessions(userId, now());
    },

    async requestPasswordReset(emailInput: string, allowed = true) {
      const email = emailInput.trim().toLowerCase();
      // Equalize the expensive password work for known and unknown addresses.
      await hashPassword(randomBytes(24).toString("base64url"));
      if (!allowed) return;
      const user = await repository.findUserByEmail(email);
      if (!user) return;
      const token = newOpaqueToken();
      const issuedAt = now();
      await repository.issuePasswordReset(user.id, hashOpaqueToken(token), new Date(issuedAt.getTime() + RESET_TTL_MS), issuedAt);
      await emailSender.sendPasswordReset({ email: user.email, name: user.name, token });
    },

    async requestEmailVerification(emailInput: string) {
      const email = emailInput.trim().toLowerCase();
      await hashPassword(randomBytes(24).toString("base64url"));
      const user = await repository.findUserByEmail(email);
      if (!user || user.emailVerifiedAt) return;
      const token = newOpaqueToken();
      const issuedAt = now();
      await repository.issueEmailVerification(user.id, hashOpaqueToken(token), new Date(issuedAt.getTime() + VERIFICATION_TTL_MS), issuedAt);
      await emailSender.sendVerification({ email: user.email, name: user.name, token });
    },

    async confirmPasswordReset(token: string, password: string) {
      if (!isStrongPassword(password)) throw new IdentityError("WEAK_PASSWORD");
      const passwordHash = await hashPassword(password);
      return repository.consumePasswordReset(hashOpaqueToken(token), passwordHash, now());
    },

    async verifyEmail(token: string) {
      return repository.consumeEmailVerification(hashOpaqueToken(token), now());
    },

    async changePassword(userId: string, currentPassword: string, newPassword: string) {
      if (!isStrongPassword(newPassword)) throw new IdentityError("WEAK_PASSWORD");
      const user = await repository.findUserById(userId);
      if (!user?.passwordHash || !await verifyPassword(currentPassword, user.passwordHash)) throw new IdentityError("INVALID_CREDENTIALS");
      const passwordHash = await hashPassword(newPassword);
      const token = newOpaqueToken();
      const updated = await repository.changePasswordAndRotateSession({
        userId,
        oldHash: user.passwordHash,
        passwordHash,
        sessionVersion: user.sessionVersion,
        tokenHash: hashOpaqueToken(token),
        expiresAt: new Date(now().getTime() + SESSION_TTL_MS),
        now: now(),
      });
      if (!updated) throw new IdentityError("SESSION_CHANGED");
      return token;
    },
  };
}

export const identityService = createIdentityService();
