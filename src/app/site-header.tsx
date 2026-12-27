"use client";

import Link from "next/link";
import SignOut from "./sign-out";
import { LanguageSwitch, useLanguage } from "./language-provider";

export default function SiteHeader({ userName, approved, canOrder, canManageCafes, canUseStaff, hasPlatformAccess }: {
  userName: string | null;
  approved: boolean;
  canOrder: boolean;
  canManageCafes: boolean;
  canUseStaff: boolean;
  hasPlatformAccess: boolean;
}) {
  const { t } = useLanguage();
  return <header className="topbar">
    <Link className="brand" href="/">café<span>hub</span></Link>
    <nav>
      <Link href="/">{t("nav.discover")}</Link>
      {userName ? <>
        {approved ? <>
          {canOrder && <Link href="/orders">{t("nav.orders")}</Link>}
          <Link href="/profile">{t("nav.profile")}</Link>
          {canUseStaff && <Link href="/kitchen">{t("nav.staff")}</Link>}
          {canManageCafes && <Link href="/owner">{t("nav.manage")}</Link>}
          {hasPlatformAccess && <Link href="/admin">{t("nav.admin")}</Link>}
        </> : <Link href="/approval-status">{t("nav.approval")}</Link>}
        <span className="nav-user">{userName}</span>
        <SignOut />
      </> : <Link href="/login">{t("nav.signIn")}</Link>}
      <LanguageSwitch />
    </nav>
  </header>;
}
