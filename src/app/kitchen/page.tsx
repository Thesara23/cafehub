import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { AuthorizationError, authorizationGuard } from "@/lib/access";
import Kitchen from "./queue";

export default async function KitchenPage() {
  if (!await currentUser()) redirect("/login");
  try { await authorizationGuard(undefined, "cafe.orders.read"); }
  catch (error) {
    if (error instanceof AuthorizationError) return <main className="wrap"><div className="empty">This account has no staff access.</div></main>;
    throw error;
  }
  return <main className="wrap"><div className="pagehead"><div className="eyebrow">Live fulfillment</div><h1>Pickup queue</h1><p className="small">Updates refresh every five seconds.</p></div><Kitchen/></main>;
}
