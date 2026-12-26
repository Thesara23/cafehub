"use client";
import { useEffect, useId, useState } from "react";
import { googleCallbackMessage } from "@/lib/identity/google-messages";

export default function GoogleAccess() {
  const [google, setGoogle] = useState<{ enabled: boolean; reason: string | null } | null>(null);
  const [message, setMessage] = useState("");
  const reasonId = useId();
  useEffect(() => {
    setMessage(googleCallbackMessage(new URLSearchParams(window.location.search).get("google")));
    void fetch("/api/auth/google/status", { cache: "no-store" }).then(response => response.json()).then(setGoogle).catch(() => setGoogle({ enabled: false, reason: "Google sign-in is unavailable." }));
  }, []);
  return <div style={{ marginTop: 14 }}>
    {message && <p className="notice neutral" role="alert">{message}</p>}
    {google?.enabled ? <a className="btn secondary" href="/api/auth/google/start">Continue with Google</a> : <>
      <button className="btn secondary" type="button" disabled aria-describedby={reasonId}>Continue with Google</button>
      <p className="small" id={reasonId}>{google?.reason || "Checking Google sign-in availability…"}</p>
    </>}
  </div>;
}
