import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export const avatarRepository = {
  async recordUpload(userId: string, avatar: { storageKey: string; mimeType: string; sizeBytes: number }) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await prisma.$transaction(async tx => {
          const previous = await tx.avatar.findUnique({ where: { userId }, select: { storageKey: true } });
          await tx.avatar.upsert({
            where: { userId },
            create: { userId, ...avatar },
            update: { ...avatar },
          });
          return previous?.storageKey ?? null;
        }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034" && attempt < 2) continue;
        throw error;
      }
    }
    throw new Error("AVATAR_REPLACEMENT_FAILED");
  },
  find(userId: string) {
    return prisma.avatar.findUnique({ where: { userId }, select: { storageKey: true, mimeType: true, sizeBytes: true } });
  },
  async remove(userId: string) {
    return prisma.$transaction(async tx => {
      const avatar = await tx.avatar.findUnique({ where: { userId }, select: { storageKey: true } });
      if (!avatar) return null;
      await tx.avatar.delete({ where: { userId } });
      return avatar.storageKey;
    });
  },
  async countUpload(userId: string, windowStart: Date) {
    const key = `avatar:${userId}`;
    return prisma.authRateLimit.upsert({
      where: { key_windowStart: { key, windowStart } },
      create: { key, windowStart, count: 1 },
      update: { count: { increment: 1 } },
      select: { count: true },
    });
  },
};
