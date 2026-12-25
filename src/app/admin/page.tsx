import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { authorizationGuard, AuthorizationError } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import Admin from "./verify";

export default async function AdminPage() {
  const user = await currentUser();
  if (!user) redirect("/login");
  try { await authorizationGuard(undefined, "platform.admin"); }
  catch (error) {
    if (error instanceof AuthorizationError) return <main className="wrap"><div className="empty">This account has no platform admin access.</div></main>;
    throw error;
  }
  const cafes = await prisma.cafe.findMany({ orderBy: { createdAt: "desc" }, select: { id: true, name: true, slug: true, city: true, published: true, verified: true, address: true } });
  return <main className="wrap"><div className="pagehead"><div className="eyebrow">Platform tools</div><h1>Café verification</h1><p className="small">Verification is audited and required before a published café appears publicly.</p></div><Admin cafes={cafes}/></main>;
}
