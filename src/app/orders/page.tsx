import { currentUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import Orders from "./orders";
export default async function OrdersPage(){const user=await currentUser();if(!user)redirect("/login");return <main className="wrap"><div className="pagehead"><div className="eyebrow">Your visits</div><h1>Your orders</h1><p className="small">Pickup updates refresh automatically.</p></div><Orders/></main>}
