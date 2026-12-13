import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import Admin from "./verify";

export default async function AdminPage() {
  const user = await currentUser();
  if (!user) redirect("/login");
  const grant = await prisma.platformGrant.findFirst({ where: { userId: user.id, role: "PLATFORM_ADMIN" } });
  if (!grant) return <main className="wrap"><div className="empty">This account has no platform admin grant.</div></main>;
  const cafes = await prisma.cafe.findMany({ orderBy: { createdAt: "desc" }, select: { id: true, name: true, slug: true, city: true, published: true, verified: true, address: true } });
  return <main className="wrap"><div className="pagehead"><div className="eyebrow">Platform tools</div><h1>Café verification</h1><p className="small">Verification is audited and required before a published café appears publicly.</p></div><Admin cafes={cafes}/></main>;
}
