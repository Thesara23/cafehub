import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { authorizationGuard, AuthorizationError } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { accountApprovalService } from "@/lib/account-approval/service";
import Owner from "./manage";
import { getServerLocale } from "@/lib/i18n/server";
import { t } from "@/lib/i18n";

export default async function OwnerPage() {
  const locale = await getServerLocale();
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.approvalStatus !== "APPROVED") redirect("/approval-status");
  let allowed;
  try { allowed = await authorizationGuard(undefined, "cafe.manage"); }
  catch (error) {
    if (error instanceof AuthorizationError) {
      if (await accountApprovalService.hasApprovedRole(user.id, "CAFE_OWNER")) return <main className="wrap"><div className="pagehead"><div className="eyebrow">{t("owner.title", locale)}</div><h1>{t("owner.yourCafes", locale)}</h1></div><Owner cafes={[]}/></main>;
      return <main className="wrap"><div className="empty">{t("owner.noAccess", locale)}</div></main>;
    }
    throw error;
  }
  const memberships = await prisma.cafeMembership.findMany({
    where: { userId: allowed.actor.id, role: "OWNER" },
    include: {
      cafe: {
        include: {
          openingHours: { orderBy: { dayOfWeek: "asc" } },
          closures: { where: { endsAt: { gt: new Date() } }, orderBy: { startsAt: "asc" } },
          categories: {
            include: {
              items: { include: { modifierGroups: { include: { options: true } } } },
            },
          },
        },
      },
    },
  });
  if (!memberships.length) return await accountApprovalService.hasApprovedRole(user.id, "CAFE_OWNER") ? <main className="wrap"><div className="pagehead"><div className="eyebrow">{t("owner.title", locale)}</div><h1>{t("owner.yourCafes", locale)}</h1></div><Owner cafes={[]}/></main> : <main className="wrap"><div className="empty">{t("owner.noAccess", locale)}</div></main>;
  return <main className="wrap"><div className="pagehead"><div className="eyebrow">{t("owner.title", locale)}</div><h1>{t("owner.yourCafes", locale)}</h1></div><Owner cafes={memberships.map(membership => ({ ...membership.cafe, membershipRole: "OWNER" as const }))}/></main>;
}
