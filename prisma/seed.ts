import { PrismaClient, AttributeState, Role, PlatformRole } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();
async function main() {
  const seedPassword = process.env.CAFEHUB_SEED_PASSWORD;
  if (!seedPassword || seedPassword.length < 12) {
    throw new Error("Set CAFEHUB_SEED_PASSWORD to a unique password with at least 12 characters before seeding.");
  }
  const passwordHash = await bcrypt.hash(seedPassword, 10);
  const accounts = [
    ["Niloofar Owner", "owner@cafehub.test"],
    ["Arman Kitchen", "kitchen@cafehub.test"],
    ["Sara Owner", "sara@cafehub.test"],
    ["Mehdi Kitchen", "mehdi@cafehub.test"],
    ["Guest Customer", "customer@cafehub.test"],
    ["Second Customer", "customer2@cafehub.test"],
    ["Platform Admin", "admin@cafehub.test"],
  ] as const;
  const users = new Map<string, { id: string }>();
  for (const [name, email] of accounts) users.set(email, await prisma.user.upsert({ where: { email }, update: {}, create: { name, email, passwordHash } }));
  await prisma.platformGrant.upsert({ where: { userId_role: { userId: users.get("admin@cafehub.test")!.id, role: PlatformRole.PLATFORM_ADMIN } }, update: {}, create: { userId: users.get("admin@cafehub.test")!.id, role: PlatformRole.PLATFORM_ADMIN } });

  const cafes = [
    { slug: "roshan-house", name: "Roshan House", description: "A slow, sunlit neighborhood café for good coffee and long conversations.", address: "12 Keshavarz Blvd", city: "Tehran", latitude: 35.7076, longitude: 51.389, quiet: AttributeState.YES, wifi: AttributeState.YES, outdoorSeating: AttributeState.YES, accessible: AttributeState.UNKNOWN },
    { slug: "blue-door", name: "Blue Door Coffee", description: "Bright roasts, a calm courtyard, and a table waiting for you.", address: "8 Hafez St", city: "Tehran", latitude: 35.697, longitude: 51.4105, quiet: AttributeState.UNKNOWN, wifi: AttributeState.YES, outdoorSeating: AttributeState.NO, accessible: AttributeState.YES },
  ];
  for (let i = 0; i < cafes.length; i++) {
    const data = cafes[i];
    const cafe = await prisma.cafe.upsert({ where: { slug: data.slug }, update: { ...data, published: true, verified: true }, create: { ...data, published: true, verified: true } });
    const ownerEmail = i === 0 ? "owner@cafehub.test" : "sara@cafehub.test";
    const kitchenEmail = i === 0 ? "kitchen@cafehub.test" : "mehdi@cafehub.test";
    for (const [email, role] of [[ownerEmail, Role.OWNER], [kitchenEmail, Role.KITCHEN]] as const) await prisma.membership.upsert({ where: { userId_cafeId_role: { userId: users.get(email)!.id, cafeId: cafe.id, role } }, update: {}, create: { userId: users.get(email)!.id, cafeId: cafe.id, role } });
    let category = await prisma.menuCategory.findFirst({ where: { cafeId: cafe.id, name: "Coffee & more" } });
    category ??= await prisma.menuCategory.create({ data: { cafeId: cafe.id, name: "Coffee & more", sortOrder: 0 } });
    for (const [name, description, priceMinor] of [["Cardamom latte", "Double espresso, steamed milk, green cardamom", 145000], ["Filter of the day", "A clean, fruit-forward seasonal pour-over", 110000], ["Pistachio cookie", "Brown butter, roasted pistachio, flaky salt", 85000]] as const) {
      await prisma.menuItem.upsert({ where: { id: `${data.slug}-${name.toLowerCase().replaceAll(" ", "-")}` }, update: { name, description, priceMinor, categoryId: category.id, cafeId: cafe.id, available: true }, create: { id: `${data.slug}-${name.toLowerCase().replaceAll(" ", "-")}`, cafeId: cafe.id, categoryId: category.id, name, description, priceMinor } });
    }
  }
}
main().finally(() => prisma.$disconnect());
