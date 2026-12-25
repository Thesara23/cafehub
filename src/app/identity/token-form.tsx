"use client";
import { useState, type FormEvent } from "react";

export function VerifyEmailForm({ token }: { token: string }) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const response = await fetch("/api/auth/verify-email", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }) });
    const result = await response.json();
    if (response.ok) setMessage(result.message);
    else setError(result.error || "The verification link is invalid or expired.");
  }
  return <form className="formcard" onSubmit={submit}><div className="eyebrow">Email verification</div><h1>Verify your email</h1>{message && <p className="notice" role="status">{message}</p>}{error && <p className="notice error" role="alert">{error}</p>}{!message && <button className="btn" disabled={!token}>Verify email</button>}</form>;
}

export function ResetPasswordForm({ token }: { token: string }) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") || "");
    if (password !== form.get("confirmPassword")) { setError("Passwords do not match."); return; }
    const response = await fetch("/api/auth/password-reset/confirm", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token, password }) });
    const result = await response.json();
    if (response.ok) setMessage(result.message);
    else setError(result.error || "The reset link or password is invalid.");
  }
  return <form className="formcard" onSubmit={submit}><div className="eyebrow">Account recovery</div><h1>Choose a new password</h1>{message && <p className="notice" role="status">{message}</p>}{error && <p className="notice error" role="alert">{error}</p>}<label className="field">New password<input type="password" name="password" required minLength={12} maxLength={128} autoComplete="new-password"/></label><label className="field">Confirm new password<input type="password" name="confirmPassword" required minLength={12} maxLength={128} autoComplete="new-password"/></label><button className="btn" disabled={!token}>Set new password</button></form>;
}
