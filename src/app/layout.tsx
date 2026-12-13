import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { currentUser } from "@/lib/auth";
import MobileNav from "./mobile-nav";
import SignOut from "./sign-out";
import { prisma } from "@/lib/prisma";
import "./styles.css";

export const metadata: Metadata = { title: "CaféHub — find your kind of café", description: "Discover neighborhood cafés and order ahead for pickup." };
export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const user = await currentUser();
  const roles = user ? (await prisma.membership.findMany({ where: { userId: user.id }, select: { role: true } })).map(m => m.role) : [];
  const isPlatformAdmin = user ? Boolean(await prisma.platformGrant.findFirst({ where: { userId: user.id, role: "PLATFORM_ADMIN" }, select: { id: true } })) : false;
  return <html lang="en"><body><header className="topbar"><Link className="brand" href="/">café<span>hub</span></Link><nav><Link href="/">Discover</Link>{user && <><Link href="/orders">My orders</Link>{roles.some(role => role === "OWNER" || role === "KITCHEN") && <Link href="/kitchen">Staff</Link>}{roles.includes("OWNER") && <Link href="/owner">Manage</Link>}{isPlatformAdmin && <Link href="/admin">Admin</Link>}<span className="nav-user">{user.name}</span><SignOut/></>}<span className="nav-user">{!user&&<Link href="/login">Sign in</Link>}</span></nav></header>{children}<footer>Good coffee, closer to you. <span>© CaféHub</span></footer><MobileNav signedIn={Boolean(user)}/></body></html>;
}
