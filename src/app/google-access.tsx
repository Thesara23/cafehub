"use client";
import { useEffect, useId, useState } from "react";
import { useLanguage } from "./language-provider";

export default function GoogleAccess({ mode = "login" }: { mode?: "login" | "register" }) {
  const [google, setGoogle] = useState<{ enabled: boolean; reason: string | null } | null>(null);
  const [message, setMessage] = useState("");
  const reasonId = useId();
  const { t } = useLanguage();
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("google");
    setMessage(code === "account-link-required" ? t("google.accountLink") : code === "email-unverified" ? t("google.unverified") : code === "cancelled" ? t("google.cancelled") : code ? t("google.failed") : "");
    void fetch("/api/auth/google/status", { cache: "no-store" }).then(response => response.json()).then(setGoogle).catch(() => setGoogle({ enabled: false, reason: null }));
  }, [t]);
  return <div style={{ marginTop: 14 }}>
    {message && <p className="notice neutral" role="alert">{message}</p>}
    {google?.enabled ? <a className="btn secondary" href={mode === "register" ? "/api/auth/google/start?mode=register" : "/api/auth/google/start"}>{t("google.continue")}</a> : <>
      <button className="btn secondary" type="button" disabled aria-describedby={reasonId}>{t("google.continue")}</button>
      <p className="small" id={reasonId}>{google?.reason || t("google.checking")}</p>
    </>}
  </div>;
}
