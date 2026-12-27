"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useLanguage } from "../language-provider";
import type { MessageKey } from "@/lib/i18n";

type StaffRole = "KITCHEN" | "WAITER" | "MANAGER";
type StaffMember = { membershipId: string; userId: string; name: string; email: string; role: "OWNER" | StaffRole; joinedAt: string };
const roles: StaffRole[] = ["KITCHEN", "WAITER", "MANAGER"];
const roleKey: Record<StaffMember["role"], MessageKey> = {
  OWNER: "profile.role.OWNER", KITCHEN: "profile.role.KITCHEN", WAITER: "profile.role.WAITER", MANAGER: "profile.role.MANAGER",
};

function errorKey(code: string | undefined): MessageKey {
  switch (code) {
    case "USER_NOT_FOUND": return "owner.staff.notFound";
    case "USER_NOT_APPROVED": return "owner.staff.notApproved";
    case "OWNER_ROLE_PROTECTED": return "owner.staff.ownerProtected";
    case "LAST_OWNER_PROTECTED": return "owner.staff.lastOwner";
    case "STAFF_ALREADY_EXISTS": return "owner.staff.alreadyExists";
    case "OWNER_ROLE_NOT_ALLOWED": case "INVALID_STAFF_ROLE": case "INVALID_STAFF_INPUT": return "owner.staff.invalidRole";
    case "RATE_LIMITED": return "owner.staff.rateLimit";
    default: return "owner.staff.error";
  }
}

export default function StaffSection({ cafeId, editable }: { cafeId: string; editable: boolean }) {
  const { locale, t } = useLanguage();
  const [members, setMembers] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function refresh() {
    setLoading(true); setError("");
    try {
      const response = await fetch(`/api/owner/cafes/${cafeId}/staff`, { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(t(errorKey(body.code)));
      setMembers(body.members as StaffMember[]);
    } catch (failure) { setError(failure instanceof Error ? failure.message : t("owner.staff.loadError")); }
    finally { setLoading(false); }
  }

  useEffect(() => { void refresh(); }, [cafeId]);

  async function addStaff(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setSuccess("");
    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      const response = await fetch(`/api/owner/cafes/${cafeId}/staff`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: data.get("email"), role: data.get("role") }), cache: "no-store",
      });
      const body = await response.json();
      if (!response.ok) throw new Error(t(errorKey(body.code)));
      form.reset(); setSuccess(t("owner.staff.added")); await refresh();
    } catch (failure) { setError(failure instanceof Error ? failure.message : t("owner.staff.error")); }
    finally { setBusy(false); }
  }

  async function changeRole(member: StaffMember, role: StaffRole) {
    setBusy(true); setError(""); setSuccess("");
    try {
      const response = await fetch(`/api/owner/cafes/${cafeId}/staff/${member.membershipId}`, {
        method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ role }), cache: "no-store",
      });
      const body = await response.json();
      if (!response.ok) throw new Error(t(errorKey(body.code)));
      setSuccess(t("owner.staff.updated")); await refresh();
    } catch (failure) { setError(failure instanceof Error ? failure.message : t("owner.staff.error")); await refresh(); }
    finally { setBusy(false); }
  }

  async function removeStaff(member: StaffMember) {
    if (!window.confirm(`${t("owner.staff.confirmRemove")} ${member.email}`)) return;
    setBusy(true); setError(""); setSuccess("");
    try {
      const response = await fetch(`/api/owner/cafes/${cafeId}/staff/${member.membershipId}`, { method: "DELETE", cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(t(errorKey(body.code)));
      setSuccess(t("owner.staff.removed")); await refresh();
    } catch (failure) { setError(failure instanceof Error ? failure.message : t("owner.staff.error")); }
    finally { setBusy(false); }
  }

  return <section className="panel staff-panel" aria-labelledby={`staff-heading-${cafeId}`}>
    <h3 id={`staff-heading-${cafeId}`}>{t("owner.staff.title")}</h3>
    {loading && <p className="small" role="status">{t("owner.staff.loading")}</p>}
    {error && <p className="notice error" role="alert">{error}</p>}
    {success && <p className="notice" role="status">{success}</p>}
    {!loading && members.length === 0 && !error && <p className="small">{t("owner.staff.empty")}</p>}
    {!loading && members.length > 0 && <div className="staff-table-wrap"><table className="staff-table">
      <thead><tr><th>{t("owner.staff.name")}</th><th>{t("owner.staff.email")}</th><th>{t("owner.staff.role")}</th><th>{t("owner.staff.joined")}</th>{editable && <th>{t("owner.staff.title")}</th>}</tr></thead>
      <tbody>{members.map(member => <tr key={member.membershipId}>
        <td>{member.name}</td><td>{member.email}</td>
        <td>{editable && member.role !== "OWNER" ? <select aria-label={`${t("owner.staff.role")} ${member.name}`} value={member.role} disabled={busy} onChange={event => void changeRole(member, event.target.value as StaffRole)}>{roles.map(role => <option key={role} value={role}>{t(roleKey[role])}</option>)}</select> : t(roleKey[member.role])}</td>
        <td>{new Date(member.joinedAt).toLocaleDateString(locale === "fa" ? "fa-IR" : "en-US")}</td>
        {editable && <td>{member.role !== "OWNER" && <button type="button" className="btn secondary staff-remove" disabled={busy} onClick={() => void removeStaff(member)}>{busy ? t("owner.staff.removing") : t("owner.staff.remove")}</button>}</td>}
      </tr>)}</tbody>
    </table></div>}
    {editable && <form className="staff-add-form" onSubmit={addStaff}>
      <label className="field">{t("owner.staff.addEmail")}<input type="email" name="email" autoComplete="email" maxLength={254} required/></label>
      <label className="field">{t("owner.staff.role")}<select name="role" defaultValue="KITCHEN">{roles.map(role => <option key={role} value={role}>{t(roleKey[role])}</option>)}</select></label>
      <button className="btn" disabled={busy}>{busy ? t("owner.staff.adding") : t("owner.staff.add")}</button>
    </form>}
  </section>;
}
