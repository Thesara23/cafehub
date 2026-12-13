"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Search, ShoppingBag, UserRound } from "lucide-react";

export default function MobileNav({ signedIn }: { signedIn: boolean }) {
  const pathname = usePathname();
  const items = [
    { href: "/", label: "Discover", icon: Search, active: pathname === "/" || pathname.startsWith("/cafes/") },
    { href: signedIn ? "/orders" : "/login", label: "Orders", icon: ShoppingBag, active: pathname === "/orders" },
    { href: signedIn ? "/account" : "/login", label: signedIn ? "Account" : "Sign in", icon: UserRound, active: ["/account", "/login", "/register"].includes(pathname) },
  ];
  return <nav className="mobile-nav" aria-label="Mobile navigation">{items.map(({ href, label, icon: Icon, active }) => (
    <Link key={label} href={href} aria-current={active ? "page" : undefined}><Icon size={20} aria-hidden="true" />{label}</Link>
  ))}</nav>;
}
