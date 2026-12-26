"use client";
import { useState, type FormEvent } from "react";

export function ConfirmAccountDeletionForm() {
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState("");

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const token = new URLSearchParams(window.location.search).get("token") || "";
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
      setState("The confirmation link is invalid or expired.");
      return;
    }
    setBusy(true);
    setState("");
    try {
      const response = await fetch("/api/account/delete/confirm", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }) });
      const result = await response.json();
      setState(response.ok ? "Your account has been deleted and personal details anonymized." : result.error || "The confirmation link is invalid or expired.");
    } catch { setState("Unable to reach the server. Check your connection and try again."); }
    finally { setBusy(false); }
  }

  return <><form onSubmit={confirm}><button className="btn" disabled={busy}>{busy ? "Deleting account…" : "Confirm account deletion"}</button></form>{state && <p className="notice" role="status">{state}</p>}</>;
}
