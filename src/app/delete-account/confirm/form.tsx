"use client";
import { useState, type FormEvent } from "react";
import { useLanguage } from "../../language-provider";

export function ConfirmAccountDeletionForm() {
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState("");

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const token = new URLSearchParams(window.location.search).get("token") || "";
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
      setState(t("delete.invalid"));
      return;
    }
    setBusy(true);
    setState("");
    try {
      const response = await fetch("/api/account/delete/confirm", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }) });
      const result = await response.json();
      setState(response.ok ? t("delete.done") : result.error || t("delete.invalid"));
    } catch { setState(t("delete.connection")); }
    finally { setBusy(false); }
  }

  return <><form onSubmit={confirm}><button className="btn" disabled={busy}>{busy ? t("delete.deleting") : t("delete.confirm")}</button></form>{state && <p className="notice" role="status">{state}</p>}</>;
}
