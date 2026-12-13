import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import Owner from "./manage";

export default async function OwnerPage() {
  const user = await currentUser();
  if (!user) redirect("/login");
  const memberships = await prisma.membership.findMany({
    where: { userId: user.id, role: "OWNER" },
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
  if (!memberships.length) return <main className="wrap"><div className="empty">This account has no owner access.</div></main>;
  return <main className="wrap"><div className="pagehead"><div className="eyebrow">Café management</div><h1>Your cafés</h1></div><Owner cafes={memberships.map(membership => membership.cafe)}/></main>;
}
