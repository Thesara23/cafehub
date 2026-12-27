import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { hashPassword, isStrongPassword } from "@/lib/identity/crypto";

export class OwnerProvisionError extends Error {
  constructor(public readonly code: "PRODUCTION" | "INVALID_INPUT" | "WEAK_PASSWORD" | "CAFE_NOT_FOUND" | "DUPLICATE_EMAIL" | "ACCOUNT_NOT_FOUND") {
    super(code);
  }
}

function uniqueConstraint(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

export async function provisionCafeOwner(input: {
  email: string;
  displayName: string;
  cafeSlug: string;
  password?: string;
  addMembership?: boolean;
}) {
  if (process.env.NODE_ENV === "production") throw new OwnerProvisionError("PRODUCTION");

  const email = input.email.trim().toLowerCase();
  const displayName = input.displayName.trim();
  const cafeSlug = input.cafeSlug.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || displayName.length < 1 || displayName.length > 100 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(cafeSlug)) {
    throw new OwnerProvisionError("INVALID_INPUT");
  }

  const cafe = await prisma.cafe.findUnique({ where: { slug: cafeSlug }, select: { id: true } });
  if (!cafe) throw new OwnerProvisionError("CAFE_NOT_FOUND");

  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) {
    if (!input.addMembership) throw new OwnerProvisionError("DUPLICATE_EMAIL");
    await prisma.cafeMembership.upsert({
      where: { userId_cafeId_role: { userId: existing.id, cafeId: cafe.id, role: "OWNER" } },
      update: {},
      create: { userId: existing.id, cafeId: cafe.id, role: "OWNER" },
    });
    return { userId: existing.id, email, cafeSlug, membershipAdded: true };
  }
  if (input.addMembership) throw new OwnerProvisionError("ACCOUNT_NOT_FOUND");
  if (!input.password || !isStrongPassword(input.password)) throw new OwnerProvisionError("WEAK_PASSWORD");

  const passwordHash = await hashPassword(input.password);
  try {
    const user = await prisma.$transaction(async tx => {
      const created = await tx.user.create({
        data: { name: displayName, email, emailVerifiedAt: new Date(), passwordHash, platformRole: "USER" },
        select: { id: true },
      });
      await tx.cafeMembership.create({ data: { userId: created.id, cafeId: cafe.id, role: "OWNER" } });
      return created;
    });
    return { userId: user.id, email, cafeSlug, membershipAdded: false };
  } catch (error) {
    if (uniqueConstraint(error)) throw new OwnerProvisionError("DUPLICATE_EMAIL");
    throw error;
  }
}
