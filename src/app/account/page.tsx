import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import SignOut from "../sign-out";
import PasswordChange from "./password-change";
import IdentityExtrasPanel from "./identity-extras";
import { accountApprovalService } from "@/lib/account-approval/service";
import { getServerLocale } from "@/lib/i18n/server";
import { t } from "@/lib/i18n";

export default async function Account() {
  const locale = await getServerLocale();
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.approvalStatus === "REJECTED") {
    const status = await accountApprovalService.status(user.id);
    return <main className="wrap"><h1>{t("account.rejectedTitle", locale)}</h1><p className="small"><a href="/approval-status">{t("account.viewDecision", locale)}</a></p>{status?.accountApplication?.decisionReason && <p className="notice neutral">{status.accountApplication.decisionReason}</p>}<SignOut/></main>;
  }
  if (user.approvalStatus === "PENDING") return <main className="wrap"><h1>{t("account.pendingTitle", locale)}</h1><p className="small"><a href="/approval-status">{t("account.viewStatus", locale)}</a></p><PasswordChange/><SignOut/></main>;
  return <main className="wrap"><h1>{t("account.title", locale)}</h1><section className="panel"><h2>{user.name}</h2><p>{user.email}</p><p className="small">{t("account.emailStatus", locale)}: {user.emailVerifiedAt ? t("account.verified", locale) : t("account.notVerified", locale)}</p><SignOut /></section><PasswordChange/><IdentityExtrasPanel/></main>;
}
