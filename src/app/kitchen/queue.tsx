"use client";

import { useCallback, useState, type FormEvent } from "react";
import { useLanguage, useVisiblePolling } from "../language-provider";
import type { MessageKey } from "@/lib/i18n";

export type StaffOrder = {
  id: string;
  cafeId: string;
  status: string;
  paymentStatus: string | null;
  totalMinor: number | null;
  currency: string | null;
  canPrepare: boolean;
  canSettle: boolean;
  createdAt: string | Date;
  note: string;
  canReject: boolean;
  canViewReceipt: boolean;
  cafe: { name: string };
  lines: { menuItemId: string | null; itemName: string; quantity: number; modifiers: { name: string }[] }[];
};
type Order = StaffOrder;
type RejectionCode = "OUT_OF_ITEM" | "CAFE_CLOSED" | "OTHER";
const next: Record<string, string> = { PENDING: "ACCEPTED", ACCEPTED: "PREPARING", PREPARING: "READY", READY: "COMPLETED" };
const label: Record<string, MessageKey> = { PENDING: "kitchen.accept", ACCEPTED: "kitchen.preparing", PREPARING: "kitchen.ready", READY: "kitchen.complete" };
const reasonLabel: Record<RejectionCode, MessageKey> = {
  OUT_OF_ITEM: "orders.rejection.OUT_OF_ITEM",
  CAFE_CLOSED: "orders.rejection.CAFE_CLOSED",
  OTHER: "orders.rejection.OTHER",
};

function RejectForm({ order, close, submit }: { order: Order; close: () => void; submit: (input: { reasonCode: RejectionCode; itemIds: string[]; note?: string; markUnavailable: boolean }) => Promise<void> }) {
  const { t } = useLanguage();
  const [reasonCode, setReasonCode] = useState<RejectionCode>("OUT_OF_ITEM");
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await submit({
      reasonCode,
      itemIds: reasonCode === "OUT_OF_ITEM" ? data.getAll("itemIds").map(String) : [],
      note: String(data.get("note") ?? "").trim() || undefined,
      markUnavailable: data.get("markUnavailable") === "on",
    });
  }
  return <form className="panel" onSubmit={event => void onSubmit(event)}>
    <label className="field">{t("orders.rejection.reason")}
      <select value={reasonCode} onChange={event => setReasonCode(event.target.value as RejectionCode)}>
        {(["OUT_OF_ITEM", "CAFE_CLOSED", "OTHER"] as const).map(code => <option key={code} value={code}>{t(reasonLabel[code])}</option>)}
      </select>
    </label>
    {reasonCode === "OUT_OF_ITEM" && <fieldset className="field"><legend>{t("orders.rejection.items")}</legend>{order.lines.map((line, index) => <label className="small" key={`${line.menuItemId ?? "removed"}-${index}`}><input type="checkbox" name="itemIds" value={line.menuItemId ?? ""} checked={Boolean(line.menuItemId && selectedItemIds.includes(line.menuItemId))} onChange={event => setSelectedItemIds(current => event.target.checked ? [...new Set([...current, line.menuItemId!])] : current.filter(id => id !== line.menuItemId))} disabled={!line.menuItemId}/>{line.quantity} × {line.itemName}</label>)}
      <label className="small"><input type="checkbox" name="markUnavailable"/>{t("orders.rejection.markUnavailable")}</label>
    </fieldset>}
    <label className="field">{t("orders.rejection.note")}<textarea name="note" maxLength={200} minLength={reasonCode === "OTHER" ? 10 : undefined} required={reasonCode === "OTHER"}/></label>
      <div className="admin-actions"><button className="btn secondary" type="button" onClick={close}>{t("orders.cancel")}</button><button className="btn" type="submit" disabled={reasonCode === "OUT_OF_ITEM" && selectedItemIds.length === 0}>{t("orders.rejection.submit")}</button></div>
  </form>;
}

export function RejectOrderButton({ canReject, status, label, disabled, onClick }: { canReject: boolean; status: string; label: string; disabled: boolean; onClick: () => void }) {
  if (!canReject || status !== "ACCEPTED") return null;
  return <button className="btn secondary" disabled={disabled} onClick={onClick}>{label}</button>;
}

export default function Kitchen({ initialOrders = [], hideCompleted = false }: { initialOrders?: StaffOrder[]; hideCompleted?: boolean }) {
  const { locale, t } = useLanguage();
  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [error, setError] = useState("");
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useVisiblePolling(useCallback(async signal => {
    try {
      const response = await fetch("/api/staff/orders", { cache: "no-store", signal });
      if (!response.ok) throw new Error(t("kitchen.accessUnavailable"));
      const body = await response.json() as Order[];
      if (signal.aborted) return;
      setOrders(body);
      setError("");
    } catch {
      if (!signal.aborted) setError(t("kitchen.accessUnavailable"));
    }
  }, [t]));
  async function action(order: Order, request: Record<string, unknown>) {
    setBusy(order.id); setError("");
    try {
      const response = await fetch(`/api/orders/${order.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(request) });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || t("kitchen.accessUnavailable"));
      setRejecting(null);
      await load();
    } catch (failure) { setError(failure instanceof Error ? failure.message : t("kitchen.accessUnavailable")); }
    finally { setBusy(null); }
  }
  const formatMoney = new Intl.NumberFormat(locale === "fa" ? "fa-IR" : "en-US");
  const statusText = (status: string) => t(`order.status.${status}` as MessageKey);
  const visibleOrders = hideCompleted ? orders.filter(order => order.status !== "COMPLETED") : orders;
  return <>
    {error && <p className="notice error" role="alert">{error}</p>}
    {visibleOrders.length ? <div className="queue">{visibleOrders.map(order => <article className="panel" key={order.id}>
      <div className="eyebrow">{order.cafe.name}</div>
      <div className="cardfoot"><h2>{statusText(order.status)}</h2><span className="small">{new Date(order.createdAt).toLocaleTimeString(locale === "fa" ? "fa-IR" : "en-US")}</span></div>
      {order.lines.map((line, index) => <div className="orderrow" key={index}><b>{line.quantity} ×</b><span style={{ flex: 1 }}>{line.itemName}<div className="small">{line.modifiers.map(modifier => modifier.name).join(", ")}</div></span></div>)}
      {order.note && <p className="notice">{t("kitchen.note")} {order.note}</p>}
      {order.paymentStatus && order.totalMinor !== null && <p className="small">{order.paymentStatus === "SETTLED" ? t("kitchen.settled") : t("kitchen.payAtPickup")} · {formatMoney.format(order.totalMinor)} {order.currency}</p>}
      <div className="order-actions">
        {next[order.status] && (order.status === "READY" ? order.canSettle : order.canPrepare) && <button className="btn" disabled={busy === order.id || (order.status === "READY" && order.paymentStatus !== "SETTLED")} title={order.status === "READY" && order.paymentStatus !== "SETTLED" ? t("kitchen.recordPaymentFirst") : ""} onClick={() => void action(order, { action: "transition", status: next[order.status], expectedStatus: order.status })}>{t(label[order.status])}</button>}
        {order.canSettle && order.paymentStatus === "UNPAID" && order.status === "READY" && <button className="btn secondary" disabled={busy === order.id} onClick={() => void action(order, { action: "settle" })}>{t("kitchen.recordPayment")}</button>}
        <RejectOrderButton canReject={order.canReject} status={order.status} label={t("orders.rejection.open")} disabled={busy === order.id} onClick={() => setRejecting(rejecting === order.id ? null : order.id)}/>
        {order.status === "COMPLETED" && order.canViewReceipt && <a className="btn secondary" href={`/receipts/${order.id}`}>{t("receipt.view")}</a>}
      </div>
      {rejecting === order.id && order.canReject && order.status === "ACCEPTED" && <RejectForm order={order} close={() => setRejecting(null)} submit={input => action(order, { action: "reject", ...input })}/>}
    </article>)}</div> : <div className="empty">{t("kitchen.empty")}</div>}
  </>;
}
