"use client";
import { useState, type FormEvent } from "react";

export default function PasswordChange() {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setMessage("");
    setError("");
    const form = new FormData(formElement);
    const response = await fetch("/api/auth/password/change", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ currentPassword: form.get("currentPassword"), newPassword: form.get("newPassword") }) });
    const result = await response.json();
    if (response.ok) { setMessage("Password updated. Other sessions were signed out."); formElement.reset(); }
    else setError(result.error || "Unable to update password.");
  }
  return <form className="formcard" onSubmit={submit}><h2>Change password</h2>{message && <p className="notice" role="status">{message}</p>}{error && <p className="notice error" role="alert">{error}</p>}<label className="field">Current password<input type="password" name="currentPassword" required maxLength={128} autoComplete="current-password"/></label><label className="field">New password<input type="password" name="newPassword" required minLength={12} maxLength={128} autoComplete="new-password"/></label><button className="btn">Update password</button></form>;
}
