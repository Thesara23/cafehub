import { Prisma, type RequestedAccountRole, type Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";

const profileSelect = { id: true, name: true, email: true, emailVerifiedAt: true, platformRole: true, approvalStatus: true } as const;

export const identityRepository = {
  findUserByEmail(email: string) {
    return prisma.user.findUnique({ where: { email } });
  },

  findUserById(id: string) {
    return prisma.user.findUnique({ where: { id } });
  },

  findProfileById(id: string) {
    return prisma.user.findUnique({ where: { id }, select: profileSelect });
  },

  createUser(data: { name: string; email: string; passwordHash: string; requestedRole: RequestedAccountRole }) {
    return prisma.$transaction(tx => tx.user.create({
      data: {
        name: data.name,
        email: data.email,
        passwordHash: data.passwordHash,
        approvalStatus: "PENDING",
        accountApplication: { create: { requestedRole: data.requestedRole, status: "PENDING" } },
      },
      select: profileSelect,
    }));
  },

  async upgradePasswordHash(userId: string, previousHash: string, passwordHash: string) {
    await prisma.user.updateMany({ where: { id: userId, passwordHash: previousHash }, data: { passwordHash } });
  },

  async createSession(userId: string, tokenHash: string, expiresAt: Date) {
    return prisma.$transaction(async tx => {
      const user = await tx.user.findUnique({ where: { id: userId }, select: { sessionVersion: true } });
      if (!user) return false;
      await tx.authSession.create({ data: { userId, tokenHash, expiresAt, sessionVersion: user.sessionVersion } });
      return true;
    });
  },

  findSession(tokenHash: string) {
    return prisma.authSession.findUnique({
      where: { tokenHash },
      include: { user: { select: { ...profileSelect, sessionVersion: true } } },
    });
  },

  async revokeAllSessions(userId: string, now: Date) {
    await prisma.$transaction(async tx => {
      await tx.user.update({ where: { id: userId }, data: { sessionVersion: { increment: 1 } } });
      await tx.authSession.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } });
    });
  },

  async issuePasswordReset(userId: string, tokenHash: string, expiresAt: Date, now: Date) {
    await prisma.$transaction(async tx => {
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`);
      await tx.passwordResetToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: now } });
      await tx.passwordResetToken.create({ data: { userId, tokenHash, expiresAt } });
    });
  },

  async consumePasswordReset(tokenHash: string, passwordHash: string, now: Date) {
    return prisma.$transaction(async tx => {
      const token = await tx.passwordResetToken.findUnique({ where: { tokenHash }, select: { id: true, userId: true, expiresAt: true, usedAt: true } });
      if (!token || token.usedAt || token.expiresAt <= now) return false;
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "User" WHERE "id" = ${token.userId} FOR UPDATE`);
      const claimed = await tx.passwordResetToken.updateMany({ where: { id: token.id, usedAt: null, expiresAt: { gt: now } }, data: { usedAt: now } });
      if (claimed.count !== 1) return false;
      await tx.user.update({ where: { id: token.userId }, data: { passwordHash, sessionVersion: { increment: 1 } } });
      await tx.authSession.updateMany({ where: { userId: token.userId, revokedAt: null }, data: { revokedAt: now } });
      return true;
    });
  },

  async issueEmailVerification(userId: string, tokenHash: string, expiresAt: Date, now: Date) {
    await prisma.$transaction(async tx => {
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`);
      await tx.emailVerificationToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: now } });
      await tx.emailVerificationToken.create({ data: { userId, tokenHash, expiresAt } });
    });
  },

  async consumeEmailVerification(tokenHash: string, now: Date) {
    return prisma.$transaction(async tx => {
      const token = await tx.emailVerificationToken.findUnique({ where: { tokenHash }, select: { id: true, userId: true, expiresAt: true, usedAt: true } });
      if (!token || token.usedAt || token.expiresAt <= now) return false;
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "User" WHERE "id" = ${token.userId} FOR UPDATE`);
      const claimed = await tx.emailVerificationToken.updateMany({ where: { id: token.id, usedAt: null, expiresAt: { gt: now } }, data: { usedAt: now } });
      if (claimed.count !== 1) return false;
      await tx.user.update({ where: { id: token.userId }, data: { emailVerifiedAt: now } });
      return true;
    });
  },

  async changePasswordAndRotateSession(input: {
    userId: string;
    oldHash: string;
    passwordHash: string;
    sessionVersion: number;
    tokenHash: string;
    expiresAt: Date;
    now: Date;
  }) {
    return prisma.$transaction(async tx => {
      const changed = await tx.user.updateMany({
        where: { id: input.userId, passwordHash: input.oldHash, sessionVersion: input.sessionVersion },
        data: { passwordHash: input.passwordHash, sessionVersion: { increment: 1 } },
      });
      if (changed.count !== 1) return false;
      await tx.authSession.updateMany({ where: { userId: input.userId, revokedAt: null }, data: { revokedAt: input.now } });
      await tx.authSession.create({ data: {
        userId: input.userId,
        tokenHash: input.tokenHash,
        sessionVersion: input.sessionVersion + 1,
        expiresAt: input.expiresAt,
      } });
      return true;
    });
  },

  incrementAuthRateLimit(keys: string[], windowStart: Date) {
    return prisma.$transaction(keys.map(key => prisma.authRateLimit.upsert({
      where: { key_windowStart: { key, windowStart } },
      create: { key, windowStart, count: 1 },
      update: { count: { increment: 1 } },
      select: { count: true },
    })));
  },

  findCafeMemberships(userId: string, cafeId: string | undefined, roles: Role[]) {
    return prisma.cafeMembership.findMany({
      where: { userId, ...(cafeId ? { cafeId } : {}), role: { in: roles } },
      select: { id: true, userId: true, cafeId: true, role: true },
    });
  },

  findCafeMembership(userId: string, cafeId: string) {
    return prisma.cafeMembership.findFirst({ where: { userId, cafeId } });
  },

  findAnyCafeMembership(userId: string) {
    return prisma.cafeMembership.findFirst({ where: { userId }, select: { id: true } });
  },

  hasOrderReadMembership(userId: string, cafeId: string) {
    return prisma.cafeMembership.findFirst({ where: { userId, cafeId, role: { in: ["OWNER", "KITCHEN", "MANAGER"] } }, select: { id: true } });
  },

  lockCafeMembership(tx: Prisma.TransactionClient, userId: string, cafeId: string, roles: Role[]) {
    if (!roles.length) throw new Error("FORBIDDEN");
    return tx.$queryRaw<{ id: string }[]>(Prisma.sql`SELECT "id" FROM "Membership" WHERE "userId" = ${userId} AND "cafeId" = ${cafeId} AND "role"::text IN (${Prisma.join(roles)}) FOR UPDATE`);
  },
};
