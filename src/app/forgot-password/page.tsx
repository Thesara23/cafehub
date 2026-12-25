"use client";
import { useState, type FormEvent } from "react";

export default function ForgotPasswordPage() {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/auth/password-reset/request", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: form.get("email") }) });
    const result = await response.json();
    if (response.ok) setMessage(result.message);
    else setError(result.message || "Unable to request a reset right now.");
  }
  return <main className="wrap"><form className="formcard" onSubmit={submit}><div className="eyebrow">Account recovery</div><h1>Reset your password</h1>{message && <p className="notice" role="status">{message}</p>}{error && <p className="notice error" role="alert">{error}</p>}<label className="field">Email<input type="email" name="email" required autoComplete="email" maxLength={254}/></label><button className="btn">Send reset instructions</button></form></main>;
}
