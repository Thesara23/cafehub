import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import Kitchen from "./queue";
export default async function KitchenPage(){const user=await currentUser();if(!user)redirect("/login");const cafes=await prisma.membership.findMany({where:{userId:user.id,role:{in:["OWNER","KITCHEN"]}},include:{cafe:{select:{id:true,name:true,slug:true}}}});if(!cafes.length)return <main className="wrap"><div className="empty">This account has no kitchen or owner access.</div></main>;return <main className="wrap"><div className="pagehead"><div className="eyebrow">Live fulfillment</div><h1>Pickup queue</h1><p className="small">Updates refresh every five seconds.</p></div><Kitchen/></main>}
