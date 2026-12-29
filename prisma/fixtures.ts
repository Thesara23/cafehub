import { PrismaClient, AttributeState, Role, PlatformRole } from "@prisma/client";
import { hashPassword } from "../src/lib/identity/crypto";
import { validateSeedEnvironment } from "../src/lib/environment";

export async function seedDevelopment(prisma: PrismaClient) {
  const seedPassword = validateSeedEnvironment();
  const passwordHash = await hashPassword(seedPassword);
  await prisma.$transaction(async tx => {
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
    for (const [name, email] of accounts) {
      const role = email === "admin@cafehub.test" ? PlatformRole.ADMIN : PlatformRole.USER;
      if (await tx.user.findUnique({ where: { email }, select: { id: true } })) continue;
      const isCustomer = email === "customer@cafehub.test" || email === "customer2@cafehub.test";
      users.set(email, await tx.user.create({ data: {
        name, email, passwordHash, platformRole: role, emailVerifiedAt: new Date(),
        ...(isCustomer ? { accountApplication: { create: { requestedRole: "CUSTOMER", status: "APPROVED" } } } : {}),
      }, select: { id: true } }));
    }

    const cafes = [
      { slug: "roshan-house", name: "Roshan House", description: "A slow, sunlit neighborhood café for good coffee and long conversations.", address: "12 Keshavarz Blvd", city: "Tehran", latitude: 35.7076, longitude: 51.389, quiet: AttributeState.YES, wifi: AttributeState.YES, outdoorSeating: AttributeState.YES, accessible: AttributeState.UNKNOWN },
      { slug: "blue-door", name: "Blue Door Coffee", description: "Bright roasts, a calm courtyard, and a table waiting for you.", address: "8 Hafez St", city: "Tehran", latitude: 35.697, longitude: 51.4105, quiet: AttributeState.UNKNOWN, wifi: AttributeState.YES, outdoorSeating: AttributeState.NO, accessible: AttributeState.YES },
    ];
    for (let i = 0; i < cafes.length; i++) {
      const data = cafes[i];
      if (await tx.cafe.findUnique({ where: { slug: data.slug }, select: { id: true } })) continue;
      const cafe = await tx.cafe.create({ data: { ...data, timezone: "Asia/Tehran", pickupEnabled: true, published: true, verified: true } });
      await tx.cafeOpeningHour.createMany({ data: Array.from({ length: 7 }, (_, dayOfWeek) => ({ cafeId: cafe.id, dayOfWeek, openMinute: 480, closeMinute: 1380 })) });
      const ownerEmail = i === 0 ? "owner@cafehub.test" : "sara@cafehub.test";
      const kitchenEmail = i === 0 ? "kitchen@cafehub.test" : "mehdi@cafehub.test";
      for (const [email, role] of [[ownerEmail, Role.OWNER], [kitchenEmail, Role.KITCHEN]] as const) {
        const user = users.get(email);
        if (user) await tx.cafeMembership.create({ data: { userId: user.id, cafeId: cafe.id, role } });
      }
      const category = await tx.menuCategory.create({ data: { cafeId: cafe.id, name: "Coffee & more", sortOrder: 0 } });
      for (const [name, description, priceMinor] of [["Cardamom latte", "Double espresso, steamed milk, green cardamom", 145000], ["Filter of the day", "A clean, fruit-forward seasonal pour-over", 110000], ["Pistachio cookie", "Brown butter, roasted pistachio, flaky salt", 85000]] as const) {
        await tx.menuItem.create({ data: { id: `${data.slug}-${name.toLowerCase().replaceAll(" ", "-")}`, cafeId: cafe.id, categoryId: category.id, name, description, priceMinor } });
      }
    }
  });
}
