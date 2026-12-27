"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import GoogleAccess from "../google-access";
import PasswordField, { hidePasswordFields } from "../identity/password-field";
import { useLanguage } from "../language-provider";

export default function Register() {
  const [requestedRole, setRequestedRole] = useState<"" | "CUSTOMER" | "CAFE_OWNER">("");
  const [googleSignup, setGoogleSignup] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const { locale, t } = useLanguage();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setGoogleSignup(params.get("google") === "choose-role");
    const code = params.get("google");
    if (code && code !== "choose-role") setError(code === "account-link-required" ? t("register.accountLink") : code === "email-unverified" ? t("register.unverified") : code === "cancelled" ? t("register.cancelled") : t("register.googleFailed"));
    window.history.replaceState(null, "", window.location.pathname);
  }, [t]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(""); setBusy(true);
    const form = event.currentTarget;
    hidePasswordFields(form);
    try {
      const body = googleSignup ? { requestedRole } : Object.fromEntries(new FormData(form));
      const response = await fetch(googleSignup ? "/api/auth/google/signup" : "/api/auth/register", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t("register.googleFailed"));
      router.push("/approval-status");
    } catch (failure) { setError(failure instanceof Error ? failure.message : t("register.googleFailed")); }
    finally { setBusy(false); }
  }

  return <main className="wrap"><form className="formcard role-signup" onSubmit={submit}>
    <div className="signup-heading"><div className="eyebrow">{googleSignup ? t("register.google") : t("register.join")}</div></div>
    <h1>{googleSignup ? t("register.googleRole") : t("register.create")}</h1>
    {error && <p className="notice error" role="alert">{error}</p>}
    {!googleSignup && <><GoogleAccess mode="register"/><p className="small signup-divider">{t("register.divider")}</p><label className="field">{t("register.name")}<input name="name" required maxLength={100}/></label><label className="field">{t("register.email")}<input type="email" name="email" required autoComplete="email" maxLength={254}/></label><PasswordField label={t("register.password")} name="password" required minLength={12} maxLength={128} autoComplete="new-password"/></>}
    <fieldset className="role-options"><legend>{t("register.chooseRole")}</legend><label><input type="radio" name={googleSignup ? "role-choice" : "requestedRole"} value="CUSTOMER" required checked={requestedRole === "CUSTOMER"} onChange={() => setRequestedRole("CUSTOMER")}/><span><strong>{t("register.customer")}</strong><small>{t("register.customerHelp")}</small></span></label><label><input type="radio" name={googleSignup ? "role-choice" : "requestedRole"} value="CAFE_OWNER" required checked={requestedRole === "CAFE_OWNER"} onChange={() => setRequestedRole("CAFE_OWNER")}/><span><strong>{t("register.owner")}</strong><small>{t("register.ownerHelp")}</small></span></label></fieldset>
    <p className="small signup-approval">{t("register.approvalNotice")}</p>
    <button className="btn" disabled={busy || !requestedRole}>{busy ? t("register.submitting") : t("register.submit")}</button>
    <p className="small">{t("register.alreadyAccount")} <Link href="/login">{t("register.signIn")}</Link></p>
  </form></main>;
}
