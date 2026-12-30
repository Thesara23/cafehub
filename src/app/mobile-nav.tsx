"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass, Search, ShoppingBag, Store, UserRound, type LucideIcon } from "lucide-react";
import { useLanguage } from "./language-provider";

type NavItem = { href: string; label: string; icon: LucideIcon; active: boolean };

export default function MobileNav({
  signedIn,
  approved,
  canOrder,
  canManageCafes,
}: {
  signedIn: boolean;
  approved: boolean;
  canOrder: boolean;
  canManageCafes: boolean;
}) {
  const pathname = usePathname();
  const { t } = useLanguage();
  const discover: NavItem = {
    href: "/",
    label: t("nav.discover"),
    icon: Search,
    active: pathname === "/" || pathname.startsWith("/cafes/"),
  };

  let items: NavItem[];

  if (!signedIn) {
    items = [
      discover,
      {
        href: "/login",
        label: t("nav.signIn"),
        icon: UserRound,
        active: pathname === "/login" || pathname === "/register",
      },
    ];
  } else if (!approved) {
    items = [
      discover,
      {
        href: "/approval-status",
        label: t("nav.status"),
        icon: UserRound,
        active: pathname === "/approval-status",
      },
    ];
  } else {
    const ownerOnly = canManageCafes && !canOrder;
    items = [
      discover,
      {
        href: ownerOnly ? "/owner" : "/orders",
        label: ownerOnly ? t("nav.manage") : t("nav.ordersShort"),
        icon: ownerOnly ? Store : ShoppingBag,
        active: pathname === "/orders" || pathname === "/owner",
      },
      {
        href: "/profile",
        label: t("nav.profile"),
        icon: UserRound,
        active: pathname === "/profile" || pathname === "/account",
      },
    ];
  }

  items.splice(1, 0, { href: "/preview", label: t("nav.preview"), icon: Compass, active: pathname === "/preview" });

  return (
    <nav className="mobile-nav" aria-label={t("nav.mobile")}>
      {items.map(({ href, label, icon: Icon, active }) => (
        <Link key={href} href={href} aria-current={active ? "page" : undefined}>
          <Icon size={20} aria-hidden="true" />
          {label}
        </Link>
      ))}
    </nav>
  );
}
