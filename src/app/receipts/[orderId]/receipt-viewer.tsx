"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useLanguage } from "../../language-provider";
import { t } from "@/lib/i18n";
import styles from "./receipt.module.css";

type ReceiptItem = { itemName: string; quantity: number; unitPriceMinor: number; lineTotalMinor: number; currency: string };
type Receipt = { receiptNumber: string; issuedAt: string; cafeName: string; customerName: string; subtotalMinor: number; totalMinor: number; currency: string; paymentMethod: "PAY_AT_PICKUP" | "ONLINE"; itemsSnapshot: ReceiptItem[] };

export default function ReceiptViewer({ orderId, platformAdmin }: { orderId: string; platformAdmin: boolean }) {
  const { locale } = useLanguage();
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(!platformAdmin);
  const money = (amount: number, currency: string) => `${new Intl.NumberFormat(locale === "fa" ? "fa-IR" : "en-US").format(amount)} ${currency}`;

  async function load(viewReason = "") {
    setLoading(true);
    setError("");
    try {
      const query = viewReason ? `?reason=${encodeURIComponent(viewReason)}` : "";
      const response = await fetch(`/api/receipts/${encodeURIComponent(orderId)}${query}`, { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || t("receipt.loadFailed", locale));
      setReceipt(body as Receipt);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : t("receipt.loadFailed", locale));
    } finally { setLoading(false); }
  }

  useEffect(() => { if (!platformAdmin) void load(); }, []);

  async function submitReason(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await load(reason.trim());
  }

  return <>
    {platformAdmin && !receipt && <form className="panel" onSubmit={submitReason}>
      <label className="field">{t("receipt.reason", locale)}<input value={reason} onChange={event => setReason(event.target.value)} minLength={10} maxLength={500} required/></label>
      <button className="btn" disabled={loading}>{t("receipt.view", locale)}</button>
    </form>}
    {loading && <p className="notice" role="status">{t("receipt.loading", locale)}</p>}
    {error && <p className="notice error" role="alert">{error}</p>}
    {receipt && <article className={`${styles.receipt} panel`}>
      <header className={styles.header}><div><div className="eyebrow">{t("receipt.title", locale)}</div><h1>{receipt.cafeName}</h1></div><button className={`${styles.printButton} btn`} type="button" onClick={() => window.print()}>{t("receipt.print", locale)}</button></header>
      <dl className={styles.meta}>
        <div><dt>{t("receipt.number", locale)}</dt><dd><bdi dir="ltr">{receipt.receiptNumber}</bdi></dd></div>
        <div><dt>{t("receipt.issuedAt", locale)}</dt><dd>{new Date(receipt.issuedAt).toLocaleString(locale === "fa" ? "fa-IR" : "en-US")}</dd></div>
        <div><dt>{t("receipt.customer", locale)}</dt><dd>{receipt.customerName}</dd></div>
        <div><dt>{t("receipt.paymentMethod", locale)}</dt><dd>{t(receipt.paymentMethod === "PAY_AT_PICKUP" ? "receipt.payment.cashAtCounter" : "receipt.payment.online", locale)}</dd></div>
      </dl>
      <h2>{t("receipt.items", locale)}</h2>
      <div className={styles.items}>{receipt.itemsSnapshot.map((item, index) => <section className={styles.item} key={`${item.itemName}-${index}`}>
        <strong>{item.itemName}</strong><span>{t("receipt.quantity", locale)}: {item.quantity}</span><span>{t("receipt.unitPrice", locale)}: {money(item.unitPriceMinor, item.currency)}</span><b>{t("receipt.lineTotal", locale)}: {money(item.lineTotalMinor, item.currency)}</b>
      </section>)}</div>
      <dl className={styles.totals}><div><dt>{t("receipt.subtotal", locale)}</dt><dd>{money(receipt.subtotalMinor, receipt.currency)}</dd></div><div><dt>{t("receipt.total", locale)}</dt><dd>{money(receipt.totalMinor, receipt.currency)}</dd></div></dl>
    </article>}
  </>;
}
