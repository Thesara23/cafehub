import { prisma } from "@/lib/prisma";

export const amenities = [
  ["quiet", "Quiet"], ["wifi", "Wi-Fi"],
  ["outdoorSeating", "Outdoor seating"], ["accessible", "Accessible"],
] as const;

const publicCafe = { published: true, verified: true, suspendedAt: null };
const summary = {
  id: true, slug: true, name: true, description: true, address: true, city: true,
  latitude: true, longitude: true, quiet: true, wifi: true, outdoorSeating: true, accessible: true,
} as const;

export function discoverCafes(p: Partial<Record<string, string>>) {
  const q = p.q?.trim().slice(0, 100);
  const city = p.city?.trim().slice(0, 100);
  return prisma.cafe.findMany({
    where: {
      ...publicCafe,
      ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { description: { contains: q, mode: "insensitive" } }] } : {}),
      ...(city ? { city: { contains: city, mode: "insensitive" } } : {}),
      ...Object.fromEntries(amenities.filter(([key]) => p[key] === "YES" || (key === "outdoorSeating" && p.outdoor === "YES")).map(([key]) => [key, "YES"])),
    },
    select: summary,
    orderBy: { name: "asc" },
  });
}

export function getPublicMenu(slug: string) {
  return prisma.cafe.findFirst({
    where: { ...publicCafe, slug },
    select: {
      ...summary,
      categories: {
        orderBy: { sortOrder: "asc" },
        select: {
          id: true, name: true,
          items: {
            where: { available: true },
            orderBy: { name: "asc" },
            select: {
              id: true, name: true, description: true, priceMinor: true, currency: true,
              modifierGroups: {
                select: {
                  id: true, name: true, required: true, minSelect: true, maxSelect: true,
                  options: { where: { available: true }, select: { id: true, name: true, priceDeltaMinor: true } },
                },
              },
            },
          },
        },
      },
    },
  });
}
