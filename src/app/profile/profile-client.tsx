"use client";

import Link from "next/link";
import { oncePerMount } from "../identity/mount-load";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLanguage } from "../language-provider";
import type { MessageKey } from "@/lib/i18n";

type Profile = {
  id: string;
  displayName: string;
  email: string;
  emailVerified: boolean;
  platformRole: "USER" | "ADMIN";
  avatarUrl: string | null;
  memberships: { cafeId: string; cafeName: string; cafeSlug: string; role: string }[];
};

const roleMessages: Record<string, MessageKey> = {
  OWNER: "profile.role.OWNER", MANAGER: "profile.role.MANAGER", KITCHEN: "profile.role.KITCHEN",
  WAITER: "profile.role.WAITER", CUSTOMER: "profile.role.CUSTOMER", USER: "profile.role.USER", ADMIN: "profile.role.ADMIN",
};

export default function ProfileClient() {
  const { t } = useLanguage();
  const translateRef = useRef(t);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  translateRef.current = t;
  const [profile, setProfile] = useState<Profile | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [avatarAction, setAvatarAction] = useState<"upload" | "remove" | null>(null);
  const avatarBusy = avatarAction !== null;

  function avatarErrorKey(code: string | undefined): MessageKey {
    if (code === "AVATAR_TOO_LARGE") return "profile.avatar.tooLarge";
    if (code === "AVATAR_WRONG_TYPE") return "profile.avatar.wrongType";
    if (code === "AVATAR_TOO_MANY_PIXELS") return "profile.avatar.tooManyPixels";
    if (code === "AVATAR_RATE_LIMIT") return "profile.avatar.rateLimit";
    return "profile.avatar.failed";
  }

  async function uploadAvatar(file: File) {
    setAvatarAction("upload"); setError(""); setSuccess("");
    try {
      if (file.size > 2 * 1024 * 1024) { setError(t("profile.avatar.tooLarge")); return; }
      const form = new FormData(); form.set("file", file);
      const response = await fetch("/api/profile/avatar", { method: "POST", body: form, cache: "no-store" });
      if (!response.ok) {
        const body: { code?: string } = await response.json().catch(() => ({}));
        throw new Error(t(avatarErrorKey(body.code)));
      }
      setProfile(current => current ? { ...current, avatarUrl: `/api/users/${current.id}/avatar?updated=${Date.now()}` } : current);
      setSuccess(t("profile.avatar.saved"));
    } catch (failure) { setError(failure instanceof Error ? failure.message : t("profile.avatar.failed")); }
    finally { setAvatarAction(null); }
  }

  async function removeAvatar() {
    setAvatarAction("remove"); setError(""); setSuccess("");
    try {
      const response = await fetch("/api/profile/avatar", { method: "DELETE", cache: "no-store" });
      if (!response.ok) throw new Error(t("profile.avatar.failed"));
      setProfile(current => current ? { ...current, avatarUrl: null } : current);
      setSuccess(t("profile.avatar.removed"));
    } catch (failure) { setError(failure instanceof Error ? failure.message : t("profile.avatar.failed")); }
    finally { setAvatarAction(null); }
  }

  const loadRef = useRef<ReturnType<typeof oncePerMount<Profile>> | null>(null);
  if (!loadRef.current) loadRef.current = oncePerMount(async () => {
    const response = await fetch("/api/account/profile", { cache: "no-store", signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error("PROFILE_LOAD_FAILED");
    return await response.json() as Profile;
  });
  const [loadFailed, setLoadFailed] = useState(false);
  function applyLoad(pending: Promise<Profile>) {
    setLoading(true); setLoadFailed(false); setError("");
    void pending.then(body => { setProfile(body); setDisplayName(body.displayName); })
      .catch(() => { setLoadFailed(true); setError(translateRef.current("profile.loadError")); })
      .finally(() => setLoading(false));
  }
  useEffect(() => { applyLoad(loadRef.current!.load()); }, []);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true); setError(""); setSuccess("");
    try {
      const response = await fetch("/api/account/profile", {
        method: "PATCH", headers: { "content-type": "application/json" },
        body: JSON.stringify({ displayName: displayName.trim() }), cache: "no-store",
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || t("profile.updateError"));
      setProfile(body as Profile); setDisplayName((body as Profile).displayName); setSuccess(t("profile.saved"));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : t("profile.updateError"));
    } finally { setSaving(false); }
  }

  const roleText = (role: string) => roleMessages[role] ? t(roleMessages[role]) : role;

  return <section className="profile-view">
    <div className="profile-heading"><div><div className="eyebrow">{t("profile.eyebrow")}</div><h1>{t("profile.title")}</h1></div></div>
    {loading && <p className="notice neutral" role="status">{t("profile.loading")}</p>}
    {!loading && error && <p className="notice error" role="alert">{error}</p>}
    {!loading && loadFailed && <button type="button" className="btn secondary" onClick={() => applyLoad(loadRef.current!.retry())}>{t("common.retry")}</button>}
    {!loading && profile && <>
      {success && <p className="notice" role="status">{success}</p>}
      <section className="panel profile-panel" aria-labelledby="profile-avatar-heading">
        <h2 id="profile-avatar-heading">{t("profile.avatar.title")}</h2>
        <div className="profile-avatar-row">
          {profile.avatarUrl
            ? <img className="profile-avatar" src={profile.avatarUrl} alt={t("profile.avatar.current")} />
            : <div className="profile-avatar profile-avatar-initials" role="img" aria-label={t("profile.avatar.current")}>{Array.from(profile.displayName.trim().split(/\s+/).slice(0, 2), part => Array.from(part)[0] ?? "").join("").toLocaleUpperCase()}</div>}
          <div className="profile-avatar-actions">
            <input ref={avatarInputRef} className="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" onChange={event => { const file = event.target.files?.[0]; if (file) void uploadAvatar(file); event.currentTarget.value = ""; }} />
            <button type="button" className="btn secondary" disabled={avatarBusy} onClick={() => avatarInputRef.current?.click()}>{avatarAction === "upload" ? t("profile.avatar.uploading") : t("profile.avatar.choose")}</button>
            {profile.avatarUrl && <button type="button" className="btn secondary" disabled={avatarBusy} onClick={() => void removeAvatar()}>{avatarAction === "remove" ? t("profile.avatar.removing") : t("profile.avatar.remove")}</button>}
          </div>
        </div>
      </section>
      <form className="panel profile-panel" onSubmit={save}>
        <label className="field">{t("profile.name")}<input value={displayName} onChange={event => setDisplayName(event.target.value)} minLength={1} maxLength={60} required/></label>
        <label className="field">{t("profile.email")}<input value={profile.email} readOnly aria-readonly="true"/></label>
        <p><strong>{t("profile.emailStatus")}:</strong> {profile.emailVerified ? t("profile.verified") : t("profile.notVerified")}</p>
        <p><strong>{t("profile.platformRole")}:</strong> {roleText(profile.platformRole)}</p>
        <button className="btn" disabled={saving}>{saving ? t("profile.saving") : t("profile.save")}</button>
      </form>
      <section className="panel profile-panel"><h2>{t("profile.memberships")}</h2>
        {profile.memberships.length === 0 ? <p className="small">{t("profile.noMemberships")}</p> : <ul className="profile-memberships">{profile.memberships.map(membership => <li key={`${membership.cafeId}-${membership.role}`}><span>{membership.cafeName}</span><span className="tag">{roleText(membership.role)}</span></li>)}</ul>}
      </section>
      <section className="panel profile-panel"><h2>{t("profile.security")}</h2><nav className="profile-security" aria-label={t("profile.security")}>
        <Link className="btn secondary" href="/account#password">{t("profile.password")}</Link>
        <Link className="btn secondary" href="/account#two-factor">{t("profile.twoFactor")}</Link>
        <Link className="btn secondary" href="/account#google-link">{t("profile.google")}</Link>
        <Link className="btn secondary" href="/account#data-export">{t("profile.export")}</Link>
        <Link className="btn secondary" href="/account#account-deletion">{t("profile.deletion")}</Link>
      </nav></section>
    </>}
  </section>;
}

