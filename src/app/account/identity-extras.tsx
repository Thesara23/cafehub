"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import PasswordField, { hidePasswordFields } from "../identity/password-field";
import { useLanguage } from "../language-provider";

import { oncePerMount } from "../identity/mount-load";
type Preferences = { emailNotificationsEnabled: boolean; marketingEnabled: boolean };

export default function IdentityExtrasPanel() {
  const { t } = useLanguage();
  const [googleLinked, setGoogleLinked] = useState(false);
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);
  const [preferences, setPreferences] = useState<Preferences>({ emailNotificationsEnabled: true, marketingEnabled: false });
  const [setup, setSetup] = useState<{ secret: string; otpauthUri: string } | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const translateRef = useRef(t);
  translateRef.current = t;
  const loadRef = useRef<ReturnType<typeof oncePerMount<Record<string, boolean>[]>> | null>(null);
  if (!loadRef.current) loadRef.current = oncePerMount(() => Promise.all([
    "/api/account/google/link", "/api/account/two-factor/status", "/api/account/preferences",
  ].map(async path => {
    const response = await fetch(path, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error("ACCOUNT_LOAD_FAILED");
    return await response.json() as Record<string, boolean>;
  })));
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  function applyLoad(pending: Promise<Record<string, boolean>[]>) {
    setLoading(true); setLoadFailed(false); setError("");
    void pending.then(([googleResult, twoFactorResult, preferenceResult]) => {
      setGoogleLinked(Boolean(googleResult.linked));
      setTwoFactorEnabled(Boolean(twoFactorResult.enabled));
      if (typeof preferenceResult.emailNotificationsEnabled === "boolean" && typeof preferenceResult.marketingEnabled === "boolean") setPreferences({ emailNotificationsEnabled: preferenceResult.emailNotificationsEnabled, marketingEnabled: preferenceResult.marketingEnabled });
    }).catch(() => { setLoadFailed(true); setError(translateRef.current("account.loadError")); }).finally(() => setLoading(false));
  }
  useEffect(() => { applyLoad(loadRef.current!.load()); }, []);
  async function send(path: string, body?: Record<string, unknown>, method = "POST") {
    const response = await fetch(path, { method, headers: body ? { "content-type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined, cache: "no-store" });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || t("account.requestFailed"));
    return result;
  }

  async function run(task: () => Promise<void>) {
    setBusy(true); setError(""); setMessage("");
    try { await task(); } catch (failure) { setError(failure instanceof Error ? failure.message : t("account.requestFailed")); }
    finally { setBusy(false); }
  }

  async function linkGoogle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    hidePasswordFields(event.currentTarget);
    const password = new FormData(event.currentTarget).get("password");
    await run(async () => {
      const result = await send("/api/account/google/link", { password });
      window.location.assign(result.url);
    });
  }

  async function startTwoFactor() {
    await run(async () => setSetup(await send("/api/account/two-factor/setup")));
  }

  async function confirmTwoFactor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = new FormData(event.currentTarget).get("code");
    await run(async () => {
      setRecoveryCodes((await send("/api/account/two-factor/confirm", { code })).recoveryCodes);
      setSetup(null); setTwoFactorEnabled(true); setMessage(t("account.recoveryCodesNotice"));
    });
  }

  async function disableTwoFactor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    hidePasswordFields(event.currentTarget);
    const form = new FormData(event.currentTarget);
    await run(async () => {
      await send("/api/account/two-factor/disable", { password: form.get("password"), code: form.get("code") });
      setTwoFactorEnabled(false); setRecoveryCodes([]); setMessage(t("account.twoFactorDisabled"));
    });
  }

  async function updatePreference(key: keyof Preferences, value: boolean) {
    const next = { ...preferences, [key]: value };
    setPreferences(next);
    await run(async () => setPreferences(await send("/api/account/preferences", { [key]: value }, "PATCH")));
  }

  async function requestDeletion() {
    await run(async () => {
      await send("/api/account/delete/request", {});
      setMessage(t("account.deletionInstructions"));
    });
  }

  if (loading) return <p role="status">{t("profile.loading")}</p>;
  if (loadFailed) return <div><p role="alert">{error}</p><button type="button" className="btn secondary" onClick={() => applyLoad(loadRef.current!.retry())}>{t("common.retry")}</button></div>;
  return <>
    {(message || error) && <p className={`notice${error ? " error" : ""}`} role={error ? "alert" : "status"}>{error || message}</p>}
    <section className="panel" id="google-link"><h2>{t("account.connectedAccounts")}</h2>{googleLinked ? <p>{t("account.googleConnected")}</p> : <form onSubmit={linkGoogle}><p className="small">{t("account.passwordBeforeGoogle")}</p><PasswordField label={t("account.currentPassword")} name="password" required maxLength={128} autoComplete="current-password"/><button className="btn" disabled={busy}>{t("account.linkGoogle")}</button></form>}</section>
    <section className="panel" id="two-factor"><h2>{t("account.twoFactor")}</h2><p className="small">{twoFactorEnabled ? t("account.authenticatorRequired") : t("account.protectAccount")}</p>{!twoFactorEnabled && !setup && <button className="btn" disabled={busy} onClick={startTwoFactor}>{t("account.setupAuthenticator")}</button>}{setup && <><p>{t("account.enterSetupKey")} <a href={setup.otpauthUri}>{t("account.openAuthLink")}</a>.</p><p><code>{setup.secret}</code></p><form onSubmit={confirmTwoFactor}><label className="field">{t("account.sixDigitCode")}<input name="code" inputMode="numeric" pattern="[0-9]{6}" minLength={6} maxLength={6} required autoComplete="one-time-code"/></label><button className="btn" disabled={busy}>{t("account.confirmRecoveryCodes")}</button></form></>}{recoveryCodes.length > 0 && <div className="notice neutral"><p>{t("account.storeCodes")}</p><ul>{recoveryCodes.map(code => <li key={code}><code>{code}</code></li>)}</ul></div>}{twoFactorEnabled && <form onSubmit={disableTwoFactor}><PasswordField label={t("account.currentPassword")} name="password" required maxLength={128} autoComplete="current-password"/><label className="field">{t("account.currentAuthCode")}<input name="code" inputMode="numeric" pattern="[0-9]{6}" minLength={6} maxLength={6} required autoComplete="one-time-code"/></label><button className="btn secondary" disabled={busy}>{t("account.disableTwoFactor")}</button></form>}</section>
    <section className="panel" id="data-export"><h2>{t("account.privacyEmail")}</h2><label className="field"><span><input type="checkbox" checked={preferences.emailNotificationsEnabled} onChange={event => updatePreference("emailNotificationsEnabled", event.target.checked)} disabled={busy}/> {t("account.emailNotifications")}</span></label><label className="field"><span><input type="checkbox" checked={preferences.marketingEnabled} onChange={event => updatePreference("marketingEnabled", event.target.checked)} disabled={busy}/> {t("account.marketing")}</span></label><a className="btn secondary" href="/api/account/export">{t("account.downloadData")}</a></section>
    <section className="panel" id="account-deletion"><h2>{t("account.deleteAccount")}</h2><p className="small">{t("account.deleteWarning")}</p><button className="btn secondary" disabled={busy} onClick={requestDeletion}>{t("account.requestDeletion")}</button></section>
  </>;
}

