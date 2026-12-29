import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { authorizationGuard, AuthorizationError } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { accountApprovalService } from "@/lib/account-approval/service";
import Owner from "./manage";
import { getServerLocale } from "@/lib/i18n/server";
import { t } from "@/lib/i18n";
import type { StaffOrder } from "../kitchen/queue";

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
  const orders = await prisma.order.findMany({
    where: { cafeId: { in: memberships.map(membership => membership.cafeId) }, status: { in: ["PENDING", "ACCEPTED", "PREPARING", "READY"] } },
    include: { cafe: { select: { name: true } }, lines: true },
    orderBy: { createdAt: "asc" },
    take: 100,
  });
  const completedOrders = await prisma.order.findMany({
    where: { cafeId: { in: memberships.map(membership => membership.cafeId) }, status: "COMPLETED" },
    select: { id: true, updatedAt: true, totalMinor: true, currency: true },
    orderBy: { updatedAt: "desc" },
    take: 20,
  });
  const initialOrders: StaffOrder[] = orders.map(order => ({ ...order, canPrepare: true, canSettle: true, canReject: order.status === "ACCEPTED", canViewReceipt: true, lines: order.lines.map(line => ({ ...line, modifiers: line.modifiers as { name: string }[] })) }));
  return <main className="wrap"><div className="pagehead"><div className="eyebrow">{t("owner.title", locale)}</div><h1>{t("owner.yourCafes", locale)}</h1></div><Owner cafes={memberships.map(membership => ({ ...membership.cafe, membershipRole: "OWNER" as const }))} initialOrders={initialOrders} completedOrders={completedOrders}/></main>;
}
