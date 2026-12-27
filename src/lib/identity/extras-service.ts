import { randomBytes } from "node:crypto";
import { createEmailSender, type EmailSender } from "./email-sender";
import { identityExtrasRepository } from "./extras-repository";
import { decryptIdentitySecret, encryptIdentitySecret, encodeBase32, hashOpaqueToken, isStrongPassword, matchingTotpCounter, newOpaqueToken, verifyPassword } from "./crypto";
import { createStorageAdapter } from "@/lib/storage";

const PENDING_TTL = 5 * 60_000;
const SESSION_TTL = 7 * 24 * 60 * 60_000;
const DELETION_TTL = 30 * 60_000;

export class IdentityExtrasError extends Error {
  constructor(public readonly code: "INVALID_CHALLENGE" | "INVALID_CODE" | "TOTP_UNAVAILABLE" | "PASSWORD_REQUIRED" | "INVALID_PASSWORD" | "ALREADY_ENABLED" | "NOT_ENABLED" | "EXPORT_LIMIT" | "DELETION_INVALID" | "SOLE_OWNER" | "DUPLICATE_IDENTITY", public readonly details?: string[]) { super(code); }
}

function normalizedRecoveryCode(code: string) { return code.replaceAll("-", "").trim().toLowerCase(); }

export function createIdentityExtrasService(options: { emailSender?: EmailSender; now?: () => Date } = {}) {
  const emailSender = options.emailSender ?? createEmailSender();
  const now = options.now ?? (() => new Date());
  async function createPendingTwoFactor(userId: string) {
    const token = newOpaqueToken();
    await identityExtrasRepository.createPendingTwoFactor(hashOpaqueToken(token), userId, new Date(now().getTime() + PENDING_TTL));
    return token;
  }
  async function twoFactorEnabled(userId: string) {
    return Boolean((await identityExtrasRepository.userForTwoFactor(userId))?.twoFactorEnabledAt);
  }
  return {
    async googleLinked(userId: string) {
      return Boolean(await identityExtrasRepository.hasGoogleIdentity(userId));
    },
    twoFactorEnabled,
    async createLoginChallengeIfRequired(userId: string) {
      if (!await twoFactorEnabled(userId)) return null;
      return createPendingTwoFactor(userId);
    },
    async pendingTwoFactorAccount(token: string) {
      return (await identityExtrasRepository.findPendingTwoFactor(hashOpaqueToken(token)))?.user.email ?? null;
    },
    createPendingTwoFactor,
    async verifyPendingTwoFactor(token: string, code: string) {
      const pending = await identityExtrasRepository.findPendingTwoFactor(hashOpaqueToken(token));
      const issuedAt = now();
      if (!pending || pending.usedAt || pending.expiresAt <= issuedAt || !pending.user.twoFactorEnabledAt || !pending.user.totpSecretEncrypted) throw new IdentityExtrasError("INVALID_CHALLENGE");
      const secret = decryptIdentitySecret(pending.user.totpSecretEncrypted);
      const counter = matchingTotpCounter(secret, code, issuedAt.getTime());
      const sessionToken = newOpaqueToken();
      const session = { tokenHash: hashOpaqueToken(sessionToken), expiresAt: new Date(issuedAt.getTime() + SESSION_TTL) };
      const success = counter !== null
        ? await identityExtrasRepository.completePendingWithTotp(pending.id, pending.userId, counter, session, issuedAt)
        : await identityExtrasRepository.completePendingWithRecovery(pending.id, pending.userId, hashOpaqueToken(normalizedRecoveryCode(code)), session, issuedAt);
      if (!success) throw new IdentityExtrasError(counter !== null ? "INVALID_CODE" : "INVALID_CHALLENGE");
      return { token: sessionToken, user: { id: pending.user.id, name: pending.user.name, email: pending.user.email, approvalStatus: pending.user.approvalStatus } };
    },
    async setupTwoFactor(userId: string) {
      const user = await identityExtrasRepository.userForTwoFactor(userId);
      if (!user?.passwordHash || user.passwordHash.startsWith("!google$")) throw new IdentityExtrasError("PASSWORD_REQUIRED");
      if (user.twoFactorEnabledAt) throw new IdentityExtrasError("ALREADY_ENABLED");
      const secret = encodeBase32(randomBytes(20));
      await identityExtrasRepository.savePendingTotpSecret(userId, encryptIdentitySecret(secret));
      const label = encodeURIComponent(`CafeHub:${user.email}`);
      const uri = `otpauth://totp/${label}?secret=${secret}&issuer=CafeHub&algorithm=SHA1&digits=6&period=30`;
      return { secret, otpauthUri: uri };
    },
    async confirmTwoFactor(userId: string, code: string) {
      const user = await identityExtrasRepository.userForTwoFactor(userId);
      if (!user?.passwordHash || user.passwordHash.startsWith("!google$")) throw new IdentityExtrasError("PASSWORD_REQUIRED");
      if (user.twoFactorEnabledAt || !user.totpSecretEncrypted) throw new IdentityExtrasError("ALREADY_ENABLED");
      const secret = decryptIdentitySecret(user.totpSecretEncrypted);
      const counter = matchingTotpCounter(secret, code, now().getTime());
      if (counter === null) throw new IdentityExtrasError("INVALID_CODE");
      const recoveryCodes = Array.from({ length: 10 }, () => randomBytes(10).toString("hex").toUpperCase().match(/.{1,5}/g)!.join("-"));
      const success = await identityExtrasRepository.enableTwoFactor(userId, user.totpSecretEncrypted, counter, recoveryCodes.map(item => hashOpaqueToken(normalizedRecoveryCode(item))), now());
      if (!success) throw new IdentityExtrasError("INVALID_CODE");
      return recoveryCodes;
    },
    async disableTwoFactor(userId: string, password: string, code: string) {
      const user = await identityExtrasRepository.userForTwoFactor(userId);
      if (!user?.twoFactorEnabledAt || !user.totpSecretEncrypted) throw new IdentityExtrasError("NOT_ENABLED");
      if (!user.passwordHash) throw new IdentityExtrasError("PASSWORD_REQUIRED");
      if (!await verifyPassword(password, user.passwordHash)) throw new IdentityExtrasError("INVALID_PASSWORD");
      const counter = matchingTotpCounter(decryptIdentitySecret(user.totpSecretEncrypted), code, now().getTime());
      if (counter === null || user.lastTotpCounter !== null && counter <= user.lastTotpCounter) throw new IdentityExtrasError("INVALID_CODE");
      if (!await identityExtrasRepository.disableTwoFactor(userId, counter)) throw new IdentityExtrasError("INVALID_CODE");
    },
    async linkGoogleAfterPassword(userId: string, password: string) {
      const user = await identityExtrasRepository.userForTwoFactor(userId);
      if (!user?.passwordHash || user.passwordHash.startsWith("!google$")) throw new IdentityExtrasError("PASSWORD_REQUIRED");
      if (!await verifyPassword(password, user.passwordHash)) throw new IdentityExtrasError("INVALID_PASSWORD");
    },
    async requestAccountDeletion(user: { id: string; email: string; name: string }) {
      const token = newOpaqueToken(), issuedAt = now();
      await identityExtrasRepository.issueDeletionToken(user.id, hashOpaqueToken(token), new Date(issuedAt.getTime() + DELETION_TTL), issuedAt);
      await emailSender.sendAccountDeletion({ email: user.email, name: user.name, token });
    },
    async confirmAccountDeletion(token: string) {
      const result = await identityExtrasRepository.deleteAccountWithToken(hashOpaqueToken(token), now());
      if (result.result === "sole-owner") throw new IdentityExtrasError("SOLE_OWNER", result.cafes);
      if (result.result !== "deleted") throw new IdentityExtrasError("DELETION_INVALID");
      if (result.avatarStorageKey) await createStorageAdapter().delete(result.avatarStorageKey);
    },
    async exportOwnData(userId: string) {
      const time = now();
      if (!await identityExtrasRepository.reserveDataExport(userId, time)) throw new IdentityExtrasError("EXPORT_LIMIT");
      const data = await identityExtrasRepository.exportData(userId);
      if (!data) throw new IdentityExtrasError("INVALID_CHALLENGE");
      return { exportedAt: time.toISOString(), account: data };
    },
    getPreferences(userId: string) { return identityExtrasRepository.getPreferences(userId); },
    setPreferences(userId: string, values: { emailNotificationsEnabled?: boolean; marketingEnabled?: boolean }) { return identityExtrasRepository.setPreferences(userId, values); },
  };
}

export const identityExtrasService = createIdentityExtrasService();
