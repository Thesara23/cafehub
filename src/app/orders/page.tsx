import { currentUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import Orders from "./orders";
import { accountApprovalService } from "@/lib/account-approval/service";
import { getServerLocale } from "@/lib/i18n/server";
import { t } from "@/lib/i18n";
export default async function OrdersPage(){const locale=await getServerLocale();const user=await currentUser();if(!user)redirect("/login");if(user.approvalStatus!=="APPROVED")redirect("/approval-status");const role=await accountApprovalService.requestedRole(user.id);if(role && role.requestedRole!=="CUSTOMER")redirect("/owner");return <main className="wrap"><div className="pagehead"><div className="eyebrow">{t("orders.title",locale)}</div><h1>{t("orders.subtitle",locale)}</h1><p className="small">{t("orders.refresh",locale)}</p></div><Orders/></main>}
