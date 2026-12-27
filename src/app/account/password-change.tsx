"use client";
import { useState, type FormEvent } from "react";
import PasswordField, { hidePasswordFields } from "../identity/password-field";
import { useLanguage } from "../language-provider";

export default function PasswordChange() {
  const { t } = useLanguage();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    hidePasswordFields(formElement);
    setMessage("");
    setError("");
    const form = new FormData(formElement);
    const response = await fetch("/api/auth/password/change", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ currentPassword: form.get("currentPassword"), newPassword: form.get("newPassword") }) });
    const result = await response.json();
    if (response.ok) { setMessage(t("password.updated")); formElement.reset(); }
    else setError(result.error || t("password.updateFailed"));
  }
  return <form id="password" className="formcard" onSubmit={submit}><h2>{t("password.change")}</h2>{message && <p className="notice" role="status">{message}</p>}{error && <p className="notice error" role="alert">{error}</p>}<PasswordField label={t("account.currentPassword")} name="currentPassword" required maxLength={128} autoComplete="current-password"/><PasswordField label={t("password.new")} name="newPassword" required minLength={12} maxLength={128} autoComplete="new-password"/><button className="btn">{t("password.update")}</button></form>;
}
