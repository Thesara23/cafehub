import type { Metadata } from "next";
import type { ReactNode } from "react";
import { currentUser } from "@/lib/auth";
import MobileNav from "./mobile-nav";
import SiteHeader from "./site-header";
import LanguageProvider from "./language-provider";
import { getServerLocale } from "@/lib/i18n/server";
import { t } from "@/lib/i18n";
import { prisma } from "@/lib/prisma";
import { accountApprovalService } from "@/lib/account-approval/service";
import "./styles.css";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale();
  return { title: t("metadata.title", locale), description: t("metadata.description", locale) };
}
export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const locale = await getServerLocale();
  const user = await currentUser();
  const approved = user?.approvalStatus === "APPROVED";
  const roles = approved ? (await prisma.cafeMembership.findMany({ where: { userId: user.id }, select: { role: true } })).map(m => m.role) : [];
  const application = approved ? await accountApprovalService.requestedRole(user.id) : null;
  const canOrder = !application || application.requestedRole === "CUSTOMER";
  const canManageCafes = roles.some(role => role === "OWNER");
  const platformPermissions = approved ? await prisma.platformPermission.findMany({ where: { userId: user.id, revokedAt: null }, select: { id: true }, take: 1 }) : [];
  const hasPlatformAccess = user?.platformRole === "ADMIN" && platformPermissions.length > 0;
  return <html lang={locale} dir={locale === "fa" ? "rtl" : "ltr"}><body><LanguageProvider initialLocale={locale}>
    <SiteHeader userName={user?.name ?? null} approved={approved} canOrder={canOrder} canManageCafes={canManageCafes} canUseStaff={roles.some(role => role === "OWNER" || role === "KITCHEN" || role === "MANAGER")} canViewReceipts={roles.some(role => role === "OWNER" || role === "MANAGER")} hasPlatformAccess={hasPlatformAccess}/>
    {children}
    <footer>{t("footer.tagline", locale)} <span>{t("footer.copyright", locale)}</span></footer>
    <MobileNav signedIn={Boolean(user)} approved={approved} canOrder={canOrder} canManageCafes={canManageCafes}/>
  </LanguageProvider></body></html>;
}
