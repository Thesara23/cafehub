import { prisma } from "@/lib/prisma";

const profileSelect = {
  id: true,
  name: true,
  email: true,
  emailVerifiedAt: true,
  platformRole: true,
  avatar: { select: { userId: true } },
  cafeMemberships: {
    select: { cafeId: true, role: true, cafe: { select: { name: true, slug: true } } },
  },
} as const;

export const profileRepository = {
  findByUserId(userId: string) {
    return prisma.user.findUnique({ where: { id: userId }, select: profileSelect });
  },
  updateDisplayName(userId: string, name: string) {
    return prisma.user.update({ where: { id: userId }, data: { name }, select: profileSelect });
  },
};
