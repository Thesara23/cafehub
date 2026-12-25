import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { authorizationGuard, AuthorizationError } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import Owner from "./manage";

export default async function OwnerPage() {
  const user = await currentUser();
  if (!user) redirect("/login");
  let allowed;
  try { allowed = await authorizationGuard(undefined, "cafe.manage"); }
  catch (error) {
    if (error instanceof AuthorizationError) return <main className="wrap"><div className="empty">This account has no café management access.</div></main>;
    throw error;
  }
  const memberships = await prisma.cafeMembership.findMany({
    where: { userId: allowed.actor.id, role: { in: ["OWNER", "MANAGER"] } },
    include: {
      cafe: {
        include: {
          categories: {
            include: {
              items: { include: { modifierGroups: { include: { options: true } } } },
            },
          },
        },
      },
    },
  });
  if (!memberships.length) return <main className="wrap"><div className="empty">This account has no café management access.</div></main>;
  return <main className="wrap"><div className="pagehead"><div className="eyebrow">Café management</div><h1>Your cafés</h1></div><Owner cafes={memberships.map(membership => membership.cafe)}/></main>;
}
