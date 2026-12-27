import { forbidden, redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { AuthorizationError, requirePlatformPermission } from "@/lib/access";
import { allPlatformPermissions, type PlatformPermission } from "@/lib/platform-admin/permissions";
import { prisma } from "@/lib/prisma";
import { getServerLocale } from "@/lib/i18n/server";
import { t } from "@/lib/i18n";
import Admin from "./verify";

export default async function AdminPage() {
  const locale = await getServerLocale();
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.approvalStatus !== "APPROVED") redirect("/approval-status");
  const permissions: PlatformPermission[] = [];
  for (const permission of allPlatformPermissions) {
    try { await requirePlatformPermission(undefined, permission); permissions.push(permission); }
    catch (error) {
      if (!(error instanceof AuthorizationError) || error.status !== 403) throw error;
    }
  }
  if (!permissions.length) forbidden();
  const cafes = permissions.includes("cafes.verify") ? await prisma.cafe.findMany({ orderBy: { createdAt: "desc" }, select: { id: true, name: true, slug: true, city: true, published: true, verified: true, suspendedAt: true, address: true } }) : [];
  return <main className="wrap"><div className="pagehead"><div className="eyebrow">{t("admin.platformTools", locale)}</div><h1>{t("admin.administration", locale)}</h1><p className="small">{t("admin.permissionNotice", locale)}</p></div><Admin cafes={cafes} permissions={permissions}/></main>;
}
