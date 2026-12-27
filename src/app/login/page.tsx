"use client";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import GoogleAccess from "../google-access";
import PasswordField, { hidePasswordFields } from "../identity/password-field";
import { useLanguage } from "../language-provider";
import { formatMessage } from "@/lib/i18n";

export default function Login() {
  const [error, setError] = useState("");
  const [pendingToken, setPendingToken] = useState("");
  const router = useRouter();
  const { locale, t } = useLanguage();
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("twoFactor") === "required") {
      setPendingToken("cookie");
    }
    const google = params.get("google");
    if (google && google !== "choose-role") setError(google === "account-link-required" ? t("login.accountLink") : google === "email-unverified" ? t("login.unverified") : google === "cancelled" ? t("login.cancelled") : google === "invalid-state" ? t("login.expired") : t("login.googleFailed"));
    window.history.replaceState(null, "", window.location.pathname);
  }, [t]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    hidePasswordFields(event.currentTarget);
    const data = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const response = pendingToken
        ? await fetch("/api/auth/two-factor/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...(pendingToken === "cookie" ? {} : { pendingToken }), code: data.code }) })
        : await fetch("/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
      const result = await response.json();
      if (response.status === 202 && result.twoFactorRequired) {
        setPendingToken(result.pendingToken);
        return;
      }
      if (response.ok) router.push(result.approvalStatus && result.approvalStatus !== "APPROVED" ? "/approval-status" : "/");
      else if (pendingToken) setError(t("login.codeFailed"));
      else if (response.status === 429) {
        const seconds = Number(response.headers.get("Retry-After"));
        setError(Number.isFinite(seconds) && seconds > 0 ? formatMessage("login.rateLimited", locale, { seconds: Math.ceil(seconds) }) : t("login.rateLimitedWait"));
      } else setError(t("login.failed"));
    } catch {
      setError(t("common.connectionFailed"));
    }
  }
  return <main className="wrap"><form className="formcard" onSubmit={submit}><div className="eyebrow">{t("login.welcome")}</div><h1>{pendingToken ? t("login.verifyYou") : t("login.signIn")}</h1><p className="small">{pendingToken ? t("login.authPrompt") : t("login.tagline")}</p>{error && <p className="notice error" role="alert">{error}</p>}{pendingToken ? <><label className="field">{t("login.authCode")}<input name="code" required minLength={6} maxLength={64} autoComplete="one-time-code"/></label><button className="btn">{t("login.verifySignIn")}</button><button type="button" className="btn secondary" onClick={() => { setPendingToken(""); setError(""); }}>{t("login.backPassword")}</button></> : <><label className="field">{t("profile.email")}<input type="email" name="email" required autoComplete="email" maxLength={254}/></label><PasswordField label={t("register.password")} name="password" required autoComplete="current-password" maxLength={128}/><button className="btn">{t("login.signIn")}</button><GoogleAccess/><p className="small" style={{ marginTop: 18 }}>{t("login.forgot")} <Link href="/forgot-password">{t("login.reset")}</Link></p><p className="small">{t("login.new")} <Link href="/register">{t("login.createAccount")}</Link></p></>}</form></main>;
}
