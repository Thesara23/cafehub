"use client";
import { useState, type FormEvent } from "react";
import PasswordField, { hidePasswordFields } from "./password-field";
import { useLanguage } from "../language-provider";

export function VerifyEmailForm({ token }: { token: string }) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const { t } = useLanguage();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const response = await fetch("/api/auth/verify-email", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }) });
    const result = await response.json();
    if (response.ok) setMessage(t("identity.emailVerified"));
    else setError(result.error || t("identity.invalidVerify"));
  }
  return <form className="formcard" onSubmit={submit}><div className="eyebrow">{t("identity.emailVerification")}</div><h1>{t("identity.verifyEmail")}</h1>{message && <p className="notice" role="status">{message}</p>}{error && <p className="notice error" role="alert">{error}</p>}{!message && <button className="btn" disabled={!token}>{t("identity.verify")}</button>}</form>;
}

export function ResetPasswordForm({ token }: { token: string }) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const { t } = useLanguage();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    hidePasswordFields(event.currentTarget);
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") || "");
    if (password !== form.get("confirmPassword")) { setError(t("identity.passwordMismatch")); return; }
    const response = await fetch("/api/auth/password-reset/confirm", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token, password }) });
    const result = await response.json();
    if (response.ok) setMessage(t("identity.resetSuccess"));
    else setError(result.error || t("identity.invalidReset"));
  }
  return <form className="formcard" onSubmit={submit}><div className="eyebrow">{t("identity.recovery")}</div><h1>{t("identity.choosePassword")}</h1>{message && <p className="notice" role="status">{message}</p>}{error && <p className="notice error" role="alert">{error}</p>}<PasswordField label={t("password.new")} name="password" required minLength={12} maxLength={128} autoComplete="new-password"/><PasswordField label={t("identity.confirmPassword")} name="confirmPassword" required minLength={12} maxLength={128} autoComplete="new-password"/><button className="btn" disabled={!token}>{t("identity.setPassword")}</button></form>;
}
