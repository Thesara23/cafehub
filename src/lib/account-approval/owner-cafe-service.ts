import { prisma } from "@/lib/prisma";

export class OwnerCafeError extends Error {
  constructor(public readonly code: "OWNER_APPROVAL_REQUIRED" | "INVALID_CAFE_DETAILS" | "SLUG_TAKEN") { super(code); }
}

export const ownerCafeService = {
  async create(userId: string, input: { slug: string; name: string; address: string; city: string }) {
    const slug = input.slug.trim().toLowerCase();
    const name = input.name.trim(), address = input.address.trim(), city = input.city.trim();
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || name.length < 2 || name.length > 120 || address.length < 3 || address.length > 250 || city.length < 1 || city.length > 100) throw new OwnerCafeError("INVALID_CAFE_DETAILS");
    try {
      return await prisma.$transaction(async tx => {
        const approved = await tx.accountApplication.findFirst({ where: { userId, requestedRole: "CAFE_OWNER", status: "APPROVED" }, select: { id: true } });
        if (!approved) throw new OwnerCafeError("OWNER_APPROVAL_REQUIRED");
        const cafe = await tx.cafe.create({ data: { slug, name, address, city, published: false, verified: false, pickupEnabled: false } });
        await tx.cafeMembership.create({ data: { userId, cafeId: cafe.id, role: "OWNER" } });
        return { id: cafe.id, slug: cafe.slug, name: cafe.name };
      }, { isolationLevel: "Serializable" });
    } catch (error) {
      if (error instanceof OwnerCafeError) throw error;
      if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") throw new OwnerCafeError("SLUG_TAKEN");
      throw error;
    }
  },
};
