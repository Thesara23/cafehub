import { Prisma, type RequestedAccountRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";

const publicUser = { id: true, name: true, email: true, emailVerifiedAt: true, platformRole: true, approvalStatus: true } as const;

export const identityExtrasRepository = {
  async createOAuthTransaction(data: { stateHash: string; nonceHash: string; codeVerifierEncrypted: string; purpose: "SIGN_IN" | "LINK"; userId: string | null; expiresAt: Date }) {
    await prisma.oAuthTransaction.create({ data });
  },
  async consumeOAuthTransaction(stateHash: string, now: Date) {
    return prisma.$transaction(async tx => {
      const state = await tx.oAuthTransaction.findUnique({ where: { stateHash } });
      if (!state) return null;
      await tx.oAuthTransaction.delete({ where: { id: state.id } });
      return state.expiresAt > now ? state : null;
    });
  },
  findGoogleIdentity(subject: string) {
    return prisma.googleIdentity.findUnique({ where: { subject }, include: { user: { select: publicUser } } });
  },
  hasGoogleIdentity(userId: string) {
    return prisma.googleIdentity.findUnique({ where: { userId }, select: { userId: true } });
  },
  findUserByEmail(email: string) {
    return prisma.user.findUnique({ where: { email } });
  },
  async createPendingGoogleSignup(data: { tokenHash: string; name: string; email: string; emailVerifiedAt: Date | null; googleSubject: string; expiresAt: Date }) {
    await prisma.pendingGoogleSignup.updateMany({ where: { email: data.email, usedAt: null }, data: { usedAt: new Date() } });
    await prisma.pendingGoogleSignup.create({ data });
  },
  async completePendingGoogleSignup(tokenHash: string, requestedRole: RequestedAccountRole, passwordHash: string, now: Date) {
    return prisma.$transaction(async tx => {
      const pending = await tx.pendingGoogleSignup.findUnique({ where: { tokenHash } });
      if (!pending || pending.usedAt || pending.expiresAt <= now) return null;
      const claimed = await tx.pendingGoogleSignup.updateMany({ where: { id: pending.id, usedAt: null, expiresAt: { gt: now } }, data: { usedAt: now } });
      if (claimed.count !== 1) return null;
      return tx.user.create({
        data: {
          name: pending.name,
          email: pending.email,
          emailVerifiedAt: pending.emailVerifiedAt,
          passwordHash,
          approvalStatus: "PENDING",
          accountApplication: { create: { requestedRole, status: "PENDING" } },
          googleIdentity: { create: { subject: pending.googleSubject, email: pending.email } },
        },
        select: publicUser,
      });
    }, { isolationLevel: "Serializable" });
  },
  linkGoogleIdentity(userId: string, subject: string, email: string) {
    return prisma.googleIdentity.create({ data: { userId, subject, email } });
  },
  userForTwoFactor(userId: string) {
    return prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true, email: true, passwordHash: true, totpSecretEncrypted: true, twoFactorEnabledAt: true, lastTotpCounter: true } });
  },
  async savePendingTotpSecret(userId: string, encryptedSecret: string) {
    return prisma.user.updateMany({ where: { id: userId, twoFactorEnabledAt: null }, data: { totpSecretEncrypted: encryptedSecret, lastTotpCounter: null } });
  },
  async enableTwoFactor(userId: string, encryptedSecret: string, counter: number, codes: string[], now: Date) {
    return prisma.$transaction(async tx => {
      const changed = await tx.user.updateMany({ where: { id: userId, twoFactorEnabledAt: null, totpSecretEncrypted: encryptedSecret }, data: { twoFactorEnabledAt: now, lastTotpCounter: counter } });
      if (changed.count !== 1) return false;
      await tx.twoFactorRecoveryCode.deleteMany({ where: { userId } });
      await tx.twoFactorRecoveryCode.createMany({ data: codes.map(codeHash => ({ userId, codeHash })) });
      return true;
    });
  },
  async disableTwoFactor(userId: string, counter: number) {
    return prisma.$transaction(async tx => {
      const changed = await tx.user.updateMany({ where: { id: userId, twoFactorEnabledAt: { not: null }, OR: [{ lastTotpCounter: null }, { lastTotpCounter: { lt: counter } }] }, data: { totpSecretEncrypted: null, twoFactorEnabledAt: null, lastTotpCounter: null } });
      if (changed.count !== 1) return false;
      await tx.twoFactorRecoveryCode.deleteMany({ where: { userId } });
      return true;
    });
  },
  async createPendingTwoFactor(tokenHash: string, userId: string, expiresAt: Date) {
    await prisma.pendingTwoFactorChallenge.create({ data: { tokenHash, userId, expiresAt } });
  },
  findPendingTwoFactor(tokenHash: string) {
    return prisma.pendingTwoFactorChallenge.findUnique({ where: { tokenHash }, include: { user: { select: { id: true, name: true, email: true, approvalStatus: true, totpSecretEncrypted: true, twoFactorEnabledAt: true, lastTotpCounter: true } } } });
  },
  async completePendingWithTotp(pendingId: string, userId: string, counter: number, session: { tokenHash: string; expiresAt: Date }, now: Date) {
    try {
      return await prisma.$transaction(async tx => {
        const challenge = await tx.pendingTwoFactorChallenge.findUnique({ where: { id: pendingId } });
        if (!challenge || challenge.userId !== userId || challenge.usedAt || challenge.expiresAt <= now) return false;
        const updated = await tx.user.updateMany({ where: { id: userId, twoFactorEnabledAt: { not: null }, OR: [{ lastTotpCounter: null }, { lastTotpCounter: { lt: counter } }] }, data: { lastTotpCounter: counter } });
        if (updated.count !== 1) return false;
        const pending = await tx.pendingTwoFactorChallenge.updateMany({ where: { id: pendingId, userId, usedAt: null, expiresAt: { gt: now } }, data: { usedAt: now } });
        if (pending.count !== 1) throw new Error("TWO_FACTOR_CHALLENGE_RACE");
        const user = await tx.user.findUnique({ where: { id: userId }, select: { sessionVersion: true } });
        if (!user) throw new Error("TWO_FACTOR_USER_MISSING");
        await tx.authSession.create({ data: { userId, sessionVersion: user.sessionVersion, tokenHash: session.tokenHash, expiresAt: session.expiresAt } });
        return true;
      });
    } catch (error) {
      if (error instanceof Error && error.message === "TWO_FACTOR_CHALLENGE_RACE") return false;
      throw error;
    }
  },
  async completePendingWithRecovery(pendingId: string, userId: string, codeHash: string, session: { tokenHash: string; expiresAt: Date }, now: Date) {
    try {
      return await prisma.$transaction(async tx => {
        const challenge = await tx.pendingTwoFactorChallenge.findUnique({ where: { id: pendingId } });
        if (!challenge || challenge.userId !== userId || challenge.usedAt || challenge.expiresAt <= now) return false;
        const user = await tx.user.findUnique({ where: { id: userId }, select: { sessionVersion: true, twoFactorEnabledAt: true } });
        if (!user?.twoFactorEnabledAt) return false;
        const code = await tx.twoFactorRecoveryCode.updateMany({ where: { userId, codeHash, usedAt: null }, data: { usedAt: now } });
        if (code.count !== 1) return false;
        const pending = await tx.pendingTwoFactorChallenge.updateMany({ where: { id: pendingId, userId, usedAt: null, expiresAt: { gt: now } }, data: { usedAt: now } });
        if (pending.count !== 1) throw new Error("TWO_FACTOR_CHALLENGE_RACE");
        await tx.authSession.create({ data: { userId, sessionVersion: user.sessionVersion, tokenHash: session.tokenHash, expiresAt: session.expiresAt } });
        return true;
      });
    } catch (error) {
      if (error instanceof Error && error.message === "TWO_FACTOR_CHALLENGE_RACE") return false;
      throw error;
    }
  },
  async setPreferences(userId: string, values: { emailNotificationsEnabled?: boolean; marketingEnabled?: boolean }) {
    return prisma.user.update({ where: { id: userId }, data: values, select: { emailNotificationsEnabled: true, marketingEnabled: true } });
  },
  getPreferences(userId: string) {
    return prisma.user.findUnique({ where: { id: userId }, select: { emailNotificationsEnabled: true, marketingEnabled: true } });
  },
  async reserveDataExport(userId: string, now: Date) {
    const changed = await prisma.user.updateMany({ where: { id: userId, OR: [{ lastDataExportAt: null }, { lastDataExportAt: { lte: new Date(now.getTime() - 24 * 60 * 60 * 1000) } }] }, data: { lastDataExportAt: now } });
    return changed.count === 1;
  },
  exportData(userId: string) {
    return prisma.user.findUnique({ where: { id: userId }, select: {
      id: true, name: true, email: true, emailVerifiedAt: true, platformRole: true,
      emailNotificationsEnabled: true, marketingEnabled: true, createdAt: true,
      cafeMemberships: { select: { role: true, cafe: { select: { id: true, name: true, slug: true } } } },
      googleIdentity: { select: { email: true, createdAt: true } },
      orders: { select: { id: true, status: true, paymentStatus: true, paymentMethod: true, currency: true, subtotalMinor: true, totalMinor: true, note: true, createdAt: true, updatedAt: true, cafe: { select: { id: true, name: true, slug: true } }, lines: { select: { itemName: true, quantity: true, unitPriceMinor: true, lineTotalMinor: true, modifiers: true } }, events: { select: { fromStatus: true, toStatus: true, action: true, createdAt: true } } } },
    } });
  },
  async issueDeletionToken(userId: string, tokenHash: string, expiresAt: Date, now: Date) {
    await prisma.$transaction(async tx => {
      await tx.accountDeletionToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: now } });
      await tx.accountDeletionToken.create({ data: { userId, tokenHash, expiresAt } });
    });
  },
  async deleteAccountWithToken(tokenHash: string, now: Date) {
    return prisma.$transaction(async tx => {
      const token = await tx.accountDeletionToken.findUnique({ where: { tokenHash } });
      if (!token || token.usedAt || token.expiresAt <= now) return { result: "invalid" as const };
      const ownerships = await tx.cafeMembership.findMany({ where: { userId: token.userId, role: "OWNER", cafe: { published: true, verified: true } }, select: { cafeId: true, cafe: { select: { name: true } } } });
      const soleOwnerNames: string[] = [];
      for (const membership of ownerships) {
        const ownerCount = await tx.cafeMembership.count({ where: { cafeId: membership.cafeId, role: "OWNER" } });
        if (ownerCount === 1) soleOwnerNames.push(membership.cafe.name);
      }
      if (soleOwnerNames.length) return { result: "sole-owner" as const, cafes: soleOwnerNames };
      const claimed = await tx.accountDeletionToken.updateMany({ where: { id: token.id, usedAt: null, expiresAt: { gt: now } }, data: { usedAt: now } });
      if (claimed.count !== 1) return { result: "invalid" as const };
      const avatar = await tx.avatar.findUnique({ where: { userId: token.userId }, select: { storageKey: true } });
      const email = `deleted+${token.userId}@redacted.invalid`;
      await tx.accountDeletionToken.deleteMany({ where: { userId: token.userId } });
      await tx.authSession.updateMany({ where: { userId: token.userId, revokedAt: null }, data: { revokedAt: now } });
      await tx.order.updateMany({ where: { customerId: token.userId }, data: { note: "" } });
      await tx.orderEvent.updateMany({ where: { actorId: token.userId }, data: { note: "" } });
      await tx.cafeAuditLog.updateMany({ where: { actorId: token.userId }, data: { details: { redacted: true } as Prisma.InputJsonValue } });
      await tx.cafeMembership.deleteMany({ where: { userId: token.userId } });
      await tx.platformGrant.deleteMany({ where: { userId: token.userId } });
      await tx.googleIdentity.deleteMany({ where: { userId: token.userId } });
      await tx.twoFactorRecoveryCode.deleteMany({ where: { userId: token.userId } });
      await tx.pendingTwoFactorChallenge.deleteMany({ where: { userId: token.userId } });
      await tx.oAuthTransaction.deleteMany({ where: { userId: token.userId } });
      await tx.passwordResetToken.deleteMany({ where: { userId: token.userId } });
      await tx.emailVerificationToken.deleteMany({ where: { userId: token.userId } });
      await tx.avatar.deleteMany({ where: { userId: token.userId } });
      await tx.user.update({ where: { id: token.userId }, data: { name: "Deleted user", email, emailVerifiedAt: null, passwordHash: null, platformRole: "USER", sessionVersion: { increment: 1 }, totpSecretEncrypted: null, twoFactorEnabledAt: null, lastTotpCounter: null, emailNotificationsEnabled: false, marketingEnabled: false } });
      return { result: "deleted" as const, avatarStorageKey: avatar?.storageKey ?? null };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  },
};
