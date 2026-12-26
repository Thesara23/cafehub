"use client";
import { useState, type FormEvent } from "react";
import { resetRequestMessage } from "@/lib/identity/messages";
import { RecoveryNotice } from "./recovery-notice";

export default function ForgotPasswordPage() {
  const [message, setMessage] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    const form = new FormData(event.currentTarget);
    try {
      await fetch("/api/auth/password-reset/request", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: form.get("email") }) });
      setMessage(resetRequestMessage);
    } catch {
      setMessage("Unable to reach the server. Check your connection and try again.");
    }
  }
  return <main className="wrap"><form className="formcard" onSubmit={submit}><div className="eyebrow">Account recovery</div><h1>Reset your password</h1>{message && <RecoveryNotice message={message}/>}<label className="field">Email<input type="email" name="email" required autoComplete="email" maxLength={254}/></label><button className="btn">Send reset instructions</button></form></main>;
}
