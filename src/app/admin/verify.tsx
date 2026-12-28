"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { PlatformPermission } from "@/lib/platform-admin/permissions";
import { useLanguage } from "../language-provider";
import { formatMessage } from "@/lib/i18n";

type Cafe = { id: string; name: string; slug: string; city: string; address: string; published: boolean; verified: boolean; suspendedAt: Date | null };
type AdminUser = { id: string; name: string; email: string; platformRole: string; suspendedAt: string | null };
type Report = { id: string; reporterId: string | null; targetType: string; targetId: string; description: string; createdAt: string };
type AuditEntry = { id: string; actorId: string; action: string; targetType: string; targetId: string; reason: string; outcome: string; createdAt: string };
type Application = { id: string; requestedRole: "CUSTOMER" | "CAFE_OWNER"; createdAt: string; user: { id: string; name: string; email: string } };

async function send(path: string, init?: RequestInit) {
  const response = await fetch(path, { ...init, cache: "no-store" });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "");
  return body;
}

export default function Admin({ cafes, permissions }: { cafes: Cafe[]; permissions: PlatformPermission[] }) {
  const [cafeRows, setCafeRows] = useState(cafes);
  const [message, setMessage] = useState("");
  const [messageIsError, setMessageIsError] = useState(false);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [usersSearched, setUsersSearched] = useState(false);
  const [userSearchLoading, setUserSearchLoading] = useState(false);
  const [applications, setApplications] = useState<Application[]>([]);
  const [applicationsLoading, setApplicationsLoading] = useState(true);
  const [applicationsError, setApplicationsError] = useState("");
  const [reportsLoading, setReportsLoading] = useState(true);
  const [reportsError, setReportsError] = useState("");
  const [auditLoading, setAuditLoading] = useState(true);
  const [auditError, setAuditError] = useState("");
  const { locale, t } = useLanguage();
  const [reports, setReports] = useState<Report[]>([]);
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [auditFilters, setAuditFilters] = useState("");
  const [auditOffset, setAuditOffset] = useState(0);
  const [auditHasNext, setAuditHasNext] = useState(false);
  const [orderResult, setOrderResult] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const has = (permission: PlatformPermission) => permissions.includes(permission);
  useEffect(() => {
    if (has("applications.review")) {
      void send("/api/admin/applications").then(result => setApplications(result.applications)).catch(error => setApplicationsError(error.message)).finally(() => setApplicationsLoading(false));
    } else setApplicationsLoading(false);
    if (has("moderation.review")) void send("/api/admin/moderation/reports").then(result => setReports(result.reports)).catch(error => setReportsError(error.message)).finally(() => setReportsLoading(false));
    if (has("audit.view")) void loadAudit(0, "").catch(error => setMessage(error.message));
    else setAuditLoading(false);
  }, []);

  async function run(task: () => Promise<void>) {
    setBusy(true); setMessage(""); setMessageIsError(false);
    try { await task(); } catch (error) { setMessage(error instanceof Error && error.message ? error.message : t("admin.requestFailed")); setMessageIsError(true); }
    finally { setBusy(false); }
  }

  async function loadAudit(offset: number, filters: string) {
    setAuditLoading(true);
    try {
      const params = new URLSearchParams(filters);
      params.set("offset", String(offset));
      params.set("limit", "50");
      const result = await send(`/api/admin/audit?${params}`);
      setLogs(result.logs);
      setAuditFilters(filters);
      setAuditOffset(offset);
      setAuditHasNext(result.logs.length === 50);
      setAuditError("");
      setMessage(t("admin.auditUpdated"));
      setMessageIsError(false);
    } catch (error) {
      setAuditError(error instanceof Error ? error.message : t("admin.auditLoadFailed"));
      throw error;
    } finally { setAuditLoading(false); }
  }

  async function cafeAction(event: FormEvent<HTMLFormElement>, cafe: Cafe) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const action = ((event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value;
    if (!action || !["verify", "reject", "suspend", "restore"].includes(action)) return;
    await run(async () => {
      const result = await send(`/api/admin/cafes/${cafe.id}/verify`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, reason: form.get("reason") }) });
      setCafeRows(current => current.map(value => value.id === cafe.id ? result.cafe : value));
      setMessage(t("admin.cafeUpdated"));
    });
  }

  async function searchUsers(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setUserSearchLoading(true);
    await run(async () => { const result = await send(`/api/admin/users?q=${encodeURIComponent(query)}`); setUsers(result.users); setUsersSearched(true); setMessage(formatMessage("admin.usersFound", locale, { count: result.users.length })); });
    setUserSearchLoading(false);
  }

  async function decideApplication(event: FormEvent<HTMLFormElement>, application: Application) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const decision = ((event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value;
    const reason = String(form.get("reason") || "").trim();
    if (decision !== "APPROVED" && decision !== "REJECTED") return;
    if (decision === "REJECTED" && reason.length < 10) { setApplicationsError(t("admin.rejectionLong")); return; }
    setApplicationsError("");
    await run(async () => {
      await send(`/api/admin/applications/${application.id}/decision`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ decision, reason }) });
      setApplications((await send("/api/admin/applications")).applications);
      setMessage(t("admin.applicationSaved"));
    });
  }

  async function userAction(event: FormEvent<HTMLFormElement>, user: AdminUser, action: "suspend" | "restore") {
    event.preventDefault();
    const reason = new FormData(event.currentTarget).get("reason");
    await run(async () => {
      await send(`/api/admin/users/${user.id}/status`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, reason }) });
      if (query.trim().length >= 2) setUsers((await send(`/api/admin/users?q=${encodeURIComponent(query)}`)).users);
      setMessage(t("admin.userUpdated"));
    });
  }

  async function reportAction(event: FormEvent<HTMLFormElement>, report: Report) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const decision = ((event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value;
    if (!decision || !["dismiss", "hide", "remove"].includes(decision)) return;
    await run(async () => {
      await send(`/api/admin/moderation/reports/${report.id}/decision`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ decision, reason: form.get("reason") }) });
      setReports((await send("/api/admin/moderation/reports")).reports);
      setMessage(t("admin.moderationSaved"));
    });
  }

  async function auditSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const params = new URLSearchParams();
    for (const key of ["actor", "action", "target", "from", "to"]) {
      const value = String(form.get(key) || "").trim();
      if (!value) continue;
      const date = key === "from" || key === "to" ? new Date(value) : null;
      if (date && !Number.isNaN(date.getTime())) params.set(key, date.toISOString());
      else params.set(key, value);
    }
    await run(() => loadAudit(0, params.toString()));
  }

  async function viewOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const orderId = String(form.get("orderId"));
    await run(async () => {
      setOrderResult(JSON.stringify((await send(`/api/admin/orders/${encodeURIComponent(orderId)}/view`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reason: form.get("reason") }) })).order, null, 2) ?? "null");
      setMessage(t("admin.orderAuditSaved"));
    });
  }

  async function rejectOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const orderId = String(form.get("orderId") || "").trim();
    const reasonCode = String(form.get("reasonCode") || "");
    const note = String(form.get("note") || "").trim();
    if (!orderId || !["CAFE_CLOSED", "OTHER"].includes(reasonCode) || note.length < 10 || note.length > 200) return;
    await run(async () => {
      await send(`/api/orders/${encodeURIComponent(orderId)}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "reject", reasonCode, note }) });
      setMessage(t("admin.orderRejectSaved"));
    });
  }

  return <div className="admin-panel">
    {message && <p className={`notice${messageIsError ? " error" : " neutral"}`} role={messageIsError ? "alert" : "status"}>{message}</p>}
    {has("applications.review") && <section className="panel"><h2>{t("admin.applications")}</h2>{applicationsLoading && <p className="small" role="status">{t("admin.loadingApplications")}</p>}{applicationsError && <p className="notice error" role="alert">{applicationsError}</p>}{!applicationsLoading && !applicationsError && applications.length === 0 && <p className="small">{t("admin.noApplications")}</p>}{applications.map(application => <article className="orderrow" key={application.id}><div><strong>{application.user.name}</strong><p className="small">{application.user.email} · {application.requestedRole === "CAFE_OWNER" ? t("approval.owner") : t("approval.customer")} · {new Date(application.createdAt).toLocaleString(locale === "fa" ? "fa-IR" : "en-US")}</p></div><form onSubmit={event => decideApplication(event, application)}><label className="field">{t("admin.decisionReason")}<input name="reason" maxLength={1000}/></label><div className="admin-actions"><button className="btn" name="decision" value="APPROVED" disabled={busy}>{t("admin.approve")}</button><button className="btn secondary" name="decision" value="REJECTED" disabled={busy}>{t("admin.reject")}</button></div></form></article>)}</section>}
    {has("cafes.verify") && <section className="panel"><h2>{t("admin.cafeReview")}</h2>{cafeRows.length === 0 && <p className="small">{t("admin.noCafes")}</p>}{cafeRows.map(cafe => <article className="panel" key={cafe.id}><div className="cardfoot"><div><h3>{cafe.name}</h3><p className="small">{cafe.address} · {cafe.city} · /{cafe.slug}</p></div><span className="status">{cafe.suspendedAt ? t("admin.suspended") : cafe.verified ? t("admin.verified") : t("admin.unverified")}</span></div><p className="small">{cafe.published ? t("admin.published") : t("admin.draft")}</p><form onSubmit={event => cafeAction(event, cafe)}><label className="field">{t("admin.reason")}<input name="reason" minLength={10} maxLength={1000} required/></label><div className="admin-actions"><button className="btn" name="action" value="verify" disabled={busy || cafe.verified}>{t("admin.verify")}</button><button className="btn secondary" name="action" value="reject" disabled={busy}>{t("admin.reject")}</button><button className="btn secondary" name="action" value="suspend" disabled={busy || Boolean(cafe.suspendedAt)}>{t("admin.suspend")}</button><button className="btn secondary" name="action" value="restore" disabled={busy || !cafe.suspendedAt}>{t("admin.restore")}</button></div></form></article>)}</section>}
    {has("users.manage") && <section className="panel"><h2>{t("admin.users")}</h2><form className="sectionhead" onSubmit={searchUsers}><label className="field">{t("admin.searchByNameEmail")}<input value={query} onChange={event => setQuery(event.target.value)} minLength={2} maxLength={100} required/></label><button className="btn" disabled={busy || userSearchLoading}>{userSearchLoading ? t("admin.searching") : t("admin.searchUsers")}</button></form>{userSearchLoading && <p className="small" role="status">{t("admin.loadingUsers")}</p>}{!userSearchLoading && users.length === 0 && <p className="small">{usersSearched ? t("admin.noUsers") : t("admin.searchUsersPrompt")}</p>}{users.map(user => <article className="orderrow" key={user.id}><div><strong>{user.name}</strong><p className="small"><bdi dir="ltr">{user.email}</bdi> · {user.platformRole} · {user.suspendedAt ? t("admin.suspended") : t("admin.active")}</p></div><div className="admin-actions"><form className="admin-action-form" onSubmit={event => userAction(event, user, "suspend")}><label className="field">{t("admin.reasonSuspend")}<input name="reason" minLength={10} maxLength={1000} required/></label><button className="btn secondary" disabled={busy || Boolean(user.suspendedAt)}>{t("admin.suspend")}</button></form><form className="admin-action-form" onSubmit={event => userAction(event, user, "restore")}><label className="field">{t("admin.reasonRestore")}<input name="reason" minLength={10} maxLength={1000} required/></label><button className="btn secondary" disabled={busy || !user.suspendedAt}>{t("admin.restore")}</button></form></div></article>)}</section>}
    {has("moderation.review") && <section className="panel"><h2>{t("admin.moderationReports")}</h2>{reportsLoading && <p className="small" role="status">{t("admin.loadingReports")}</p>}{reportsError && <p className="notice error" role="alert">{reportsError}</p>}{!reportsLoading && !reportsError && reports.length === 0 && <p className="small">{t("admin.noReports")}</p>}{reports.map(report => <article className="panel" key={report.id}><p><strong>{report.targetType}</strong> · {report.targetId}</p><p>{report.description}</p><form onSubmit={event => reportAction(event, report)}><label className="field">{t("admin.reason")}<input name="reason" minLength={10} maxLength={1000} required/></label><div className="admin-actions"><button className="btn secondary" name="decision" value="dismiss" disabled={busy}>{t("admin.dismiss")}</button><button className="btn secondary" name="decision" value="hide" disabled={busy}>{t("admin.hide")}</button><button className="btn secondary" name="decision" value="remove" disabled={busy}>{t("admin.remove")}</button></div></form></article>)}</section>}
    {has("audit.view") && <section className="panel"><h2>{t("admin.auditLog")}</h2>{auditLoading && <p className="small" role="status">{t("admin.loadingAudit")}</p>}{auditError && <p className="notice error" role="alert">{auditError}</p>}<form className="detailgrid" onSubmit={auditSearch}>{([["actor", t("admin.actor")], ["action", t("admin.action")], ["target", t("admin.target")], ["from", t("admin.fromLocal")], ["to", t("admin.toLocal")]] as const).map(([name, label]) => <label className="field" key={name}>{label}<input name={name} type={name === "from" || name === "to" ? "datetime-local" : "text"}/></label>)}<button className="btn" disabled={busy}>{t("admin.filterAudit")}</button></form>{!auditLoading && !auditError && logs.length === 0 && <p className="small">{t("admin.noAuditMatches")}</p>}{logs.map(log => <article className="orderrow" key={log.id}><div><strong>{log.action}</strong><p className="small">{log.actorId} · {log.targetType} {log.targetId} · {log.outcome}</p><p className="small">{log.reason || t("admin.noReason")} · {new Date(log.createdAt).toLocaleString(locale === "fa" ? "fa-IR" : "en-US")}</p></div></article>)}<div className="sectionhead"><span className="small">{t("admin.page")} {Math.floor(auditOffset / 50) + 1}</span><div><button className="btn secondary" type="button" disabled={busy || auditOffset === 0} onClick={() => void run(() => loadAudit(Math.max(0, auditOffset - 50), auditFilters))}>{t("admin.previous")}</button> <button className="btn secondary" type="button" disabled={busy || !auditHasNext} onClick={() => void run(() => loadAudit(auditOffset + 50, auditFilters))}>{t("admin.next")}</button></div></div></section>}
    {has("orders.view_justified") && <section className="panel"><h2>{t("admin.orderAccess")}</h2><form onSubmit={viewOrder}><label className="field">{t("admin.orderId")}<input name="orderId" required/></label><label className="field">{t("admin.reasonAccess")}<input name="reason" minLength={10} maxLength={1000} required/></label><button className="btn" disabled={busy}>{t("admin.viewOrder")}</button></form>{orderResult !== null && <pre className="notice neutral admin-result">{orderResult}</pre>}</section>}
    {has("orders.override") && <section className="panel"><h2>{t("admin.orderReject")}</h2><form onSubmit={rejectOrder}><label className="field">{t("admin.orderRejectId")}<input name="orderId" required/></label><label className="field">{t("orders.rejection.reason")}<select name="reasonCode" defaultValue="CAFE_CLOSED"><option value="CAFE_CLOSED">{t("orders.rejection.CAFE_CLOSED")}</option><option value="OTHER">{t("orders.rejection.OTHER")}</option></select></label><label className="field">{t("admin.orderRejectReason")}<textarea name="note" minLength={10} maxLength={200} required/></label><button className="btn secondary" disabled={busy}>{t("admin.orderRejectSubmit")}</button></form></section>}
    {has("messages.view_justified") && <section className="panel"><h2>{t("admin.messageAccess")}</h2><p className="small" role="status">{t("admin.messageUnavailable")}</p></section>}
  </div>;
}
