"use client";
import { useState, type FormEvent } from "react";
import { RecoveryNotice } from "./recovery-notice";
import { useLanguage } from "../language-provider";

export default function ForgotPasswordPage() {
  const [message, setMessage] = useState("");
  const { t } = useLanguage();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    const form = new FormData(event.currentTarget);
    try {
      await fetch("/api/auth/password-reset/request", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: form.get("email") }) });
      setMessage(t("identity.resetRequested"));
    } catch {
      setMessage(t("common.connectionFailed"));
    }
  }
  return <main className="wrap"><form className="formcard" onSubmit={submit}><div className="eyebrow">{t("identity.recovery")}</div><h1>{t("forgot.title")}</h1>{message && <RecoveryNotice message={message}/>}<label className="field">{t("profile.email")}<input type="email" name="email" required autoComplete="email" maxLength={254}/></label><button className="btn">{t("forgot.send")}</button></form></main>;
}
