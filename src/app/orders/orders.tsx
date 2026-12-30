"use client";
import { useCallback, useState } from "react";
import { useLanguage, useVisiblePolling } from "../language-provider";
import { t, type MessageKey } from "@/lib/i18n";
type RejectionCode="OUT_OF_ITEM"|"CAFE_CLOSED"|"OTHER";
type Order={id:string;status:string;paymentStatus:string;totalMinor:number;createdAt:string;rejectionCode:RejectionCode|null;rejectionNote:string|null;cafe:{name:string;slug:string};lines:{itemName:string;quantity:number;lineTotalMinor:number;modifiers:unknown}[]};
export function orderRejectionLabel(code:RejectionCode,locale:string){return t(`orders.rejection.${code}` as MessageKey,locale)}
export default function Orders(){const {locale,t}=useLanguage();const [orders,setOrders]=useState<Order[]>([]);const [error,setError]=useState("");const format = new Intl.NumberFormat(locale === "fa" ? "fa-IR" : "en-US");const money=(n:number)=>`${format.format(n)} IRR`;const orderStatus=(status:string)=>{const key=`order.status.${status}` as MessageKey;return t(key)};
const load = useVisiblePolling(useCallback(async signal => {
  try {
    const response = await fetch("/api/orders/mine", { signal });
    if (!response.ok) throw new Error(t("orders.loadFailed"));
    const next = await response.json() as Order[];
    if (signal.aborted) return;
    setOrders(next);
  } catch {
    if (!signal.aborted) setError(t("orders.loadFailed"));
  }
}, [t]));
async function cancel(id:string){const r=await fetch(`/api/orders/${id}`,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({action:"cancel"})});const d=await r.json();if(!r.ok)setError(d.error||t("orders.loadFailed"));load()}return <div>{error&&<p className="notice error">{error}</p>}{orders.length?orders.map(o=><article className="panel" key={o.id}><div className="cardfoot" style={{margin:0,padding:0,border:0}}><div><h2 style={{marginBottom:4}}>{o.cafe.name}</h2><span className="small">{new Date(o.createdAt).toLocaleString(locale==="fa"?"fa-IR":"en-US")}</span></div><span className="status">{orderStatus(o.status)}</span></div>{o.status==="REJECTED"&&o.rejectionCode&&<p className="notice error">{orderRejectionLabel(o.rejectionCode,locale)}{o.rejectionNote&&<> {t("orders.rejection.note")} : {o.rejectionNote}</>}</p>}<div style={{marginTop:16}}>{o.lines.map((l,i)=><div className="orderrow" key={i}><span>{l.quantity} × {l.itemName}</span><b>{money(l.lineTotalMinor)}</b></div>)}</div><div className="cardfoot"><span>{o.paymentStatus==="SETTLED"?t("orders.paid"):t("orders.pay")}</span><b>{money(o.totalMinor)}</b></div>{o.status==="COMPLETED"&&<a className="btn secondary" href={`/receipts/${o.id}`}>{t("receipt.view")}</a>}{o.status==="PENDING"&&<button className="btn secondary" onClick={()=>cancel(o.id)}>{t("orders.cancel")}</button>}</article>):<div className="empty">{t("orders.empty")} <a href="/">{t("orders.findCafe")}</a></div>}</div>}
