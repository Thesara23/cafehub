"use client";
import { useEffect, useState, type FormEvent } from "react";

type Preferences = { emailNotificationsEnabled: boolean; marketingEnabled: boolean };

export default function IdentityExtrasPanel() {
  const [googleLinked, setGoogleLinked] = useState(false);
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);
  const [preferences, setPreferences] = useState<Preferences>({ emailNotificationsEnabled: true, marketingEnabled: false });
  const [setup, setSetup] = useState<{ secret: string; otpauthUri: string } | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void Promise.all([
      fetch("/api/account/google/link", { cache: "no-store" }).then(response => response.json()),
      fetch("/api/account/two-factor/status", { cache: "no-store" }).then(response => response.json()),
      fetch("/api/account/preferences", { cache: "no-store" }).then(response => response.json()),
    ]).then(([googleResult, twoFactorResult, preferenceResult]) => {
      setGoogleLinked(Boolean(googleResult.linked));
      setTwoFactorEnabled(Boolean(twoFactorResult.enabled));
      if (typeof preferenceResult.emailNotificationsEnabled === "boolean" && typeof preferenceResult.marketingEnabled === "boolean") setPreferences(preferenceResult);
    }).catch(() => setError("Account settings could not be loaded."));
  }, []);

  async function send(path: string, body?: Record<string, unknown>, method = "POST") {
    const response = await fetch(path, { method, headers: body ? { "content-type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined, cache: "no-store" });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "The request could not be completed.");
    return result;
  }

  async function run(task: () => Promise<void>) {
    setBusy(true); setError(""); setMessage("");
    try { await task(); } catch (failure) { setError(failure instanceof Error ? failure.message : "The request could not be completed."); }
    finally { setBusy(false); }
  }

  async function linkGoogle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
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
      setSetup(null); setTwoFactorEnabled(true); setMessage("Save these recovery codes now. They are shown only once.");
    });
  }

  async function disableTwoFactor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await run(async () => {
      await send("/api/account/two-factor/disable", { password: form.get("password"), code: form.get("code") });
      setTwoFactorEnabled(false); setRecoveryCodes([]); setMessage("Two-factor authentication is disabled.");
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
      setMessage("If this account can be deleted, confirmation instructions will be sent.");
    });
  }

  return <>
    {(message || error) && <p className={`notice${error ? " error" : ""}`} role={error ? "alert" : "status"}>{error || message}</p>}
    <section className="panel"><h2>Connected accounts</h2>{googleLinked ? <p>Google is connected to this account.</p> : <form onSubmit={linkGoogle}><p className="small">Enter your password before linking a Google account.</p><label className="field">Current password<input type="password" name="password" required maxLength={128} autoComplete="current-password"/></label><button className="btn" disabled={busy}>Link Google</button></form>}</section>
    <section className="panel"><h2>Two-factor authentication</h2><p className="small">{twoFactorEnabled ? "An authenticator app is required at sign-in." : "Add an authenticator app and recovery codes to protect your account."}</p>{!twoFactorEnabled && !setup && <button className="btn" disabled={busy} onClick={startTwoFactor}>Set up authenticator</button>}{setup && <><p>Enter this setup key in your authenticator app, or <a href={setup.otpauthUri}>open the authenticator link</a>.</p><p><code>{setup.secret}</code></p><form onSubmit={confirmTwoFactor}><label className="field">Six-digit authenticator code<input name="code" inputMode="numeric" pattern="[0-9]{6}" minLength={6} maxLength={6} required autoComplete="one-time-code"/></label><button className="btn" disabled={busy}>Confirm and create recovery codes</button></form></>}{recoveryCodes.length > 0 && <div className="notice neutral"><p>Store these codes somewhere safe. Each code works once.</p><ul>{recoveryCodes.map(code => <li key={code}><code>{code}</code></li>)}</ul></div>}{twoFactorEnabled && <form onSubmit={disableTwoFactor}><label className="field">Current password<input type="password" name="password" required maxLength={128} autoComplete="current-password"/></label><label className="field">Current authenticator code<input name="code" inputMode="numeric" pattern="[0-9]{6}" minLength={6} maxLength={6} required autoComplete="one-time-code"/></label><button className="btn secondary" disabled={busy}>Disable two-factor authentication</button></form>}</section>
    <section className="panel"><h2>Privacy and email</h2><label className="field"><span><input type="checkbox" checked={preferences.emailNotificationsEnabled} onChange={event => updatePreference("emailNotificationsEnabled", event.target.checked)} disabled={busy}/> Email notifications</span></label><label className="field"><span><input type="checkbox" checked={preferences.marketingEnabled} onChange={event => updatePreference("marketingEnabled", event.target.checked)} disabled={busy}/> CaféHub marketing</span></label><a className="btn secondary" href="/api/account/export">Download my data</a></section>
    <section className="panel"><h2>Delete account</h2><p className="small">We will send a confirmation link. Active cafés with no other owner must be transferred first.</p><button className="btn secondary" disabled={busy} onClick={requestDeletion}>Request account deletion</button></section>
  </>;
}
