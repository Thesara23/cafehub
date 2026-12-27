import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { AuthorizationError, authorizationGuard } from "@/lib/access";
import Kitchen from "./queue";
import { getServerLocale } from "@/lib/i18n/server";
import { t } from "@/lib/i18n";

export default async function KitchenPage() {
  const locale = await getServerLocale();
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.approvalStatus !== "APPROVED") redirect("/approval-status");
  try { await authorizationGuard(undefined, "cafe.orders.read"); }
  catch (error) {
    if (error instanceof AuthorizationError) return <main className="wrap"><div className="empty">{t("kitchen.noAccess", locale)}</div></main>;
    throw error;
  }
  return <main className="wrap"><div className="pagehead"><div className="eyebrow">{t("kitchen.live", locale)}</div><h1>{t("kitchen.queue", locale)}</h1><p className="small">{t("kitchen.refresh", locale)}</p></div><Kitchen/></main>;
}
