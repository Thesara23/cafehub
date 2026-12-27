import { redirect } from "next/navigation";
import Link from "next/link";
import { currentUser } from "@/lib/auth";
import { accountApprovalService } from "@/lib/account-approval/service";
import SignOut from "../sign-out";
import { getServerLocale } from "@/lib/i18n/server";
import { t } from "@/lib/i18n";

export default async function ApprovalStatusPage() {
  const locale = await getServerLocale();
  const user = await currentUser();
  if (!user) redirect("/login");
  const status = await accountApprovalService.status(user.id);
  if (!status) redirect("/login");
  const rejected = status.approvalStatus === "REJECTED";
  const approved = status.approvalStatus === "APPROVED";
  return <main className="wrap"><section className="formcard approval-status">
    <div className="eyebrow">{t("approval.accountAccess", locale)}</div>
    <h1>{approved ? t("approval.approved", locale) : rejected ? t("approval.rejected", locale) : t("approval.pending", locale)}</h1>
    {status.accountApplication && <p>{status.accountApplication.requestedRole === "CAFE_OWNER" ? t("approval.owner", locale) : t("approval.customer", locale)}</p>}
    {rejected && status.accountApplication?.decisionReason && <p className="notice neutral"><strong>{t("approval.reason", locale)}</strong> {status.accountApplication.decisionReason}</p>}
    {approved && <p className="small">{t("approval.available", locale)}</p>}
    {status.approvalStatus === "PENDING" && <><p className="small">{t("approval.pendingHelp", locale)}</p><p><Link className="btn secondary" href="/account#password">{t("approval.changePassword", locale)}</Link></p></>}
    {approved && <p><Link className="btn" href="/">{t("approval.continue", locale)}</Link></p>}
    <SignOut />
  </section></main>;
}
