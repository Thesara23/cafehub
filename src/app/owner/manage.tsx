"use client";

import { useState } from "react";
import { useLanguage } from "../language-provider";
import type { MessageKey } from "@/lib/i18n";
import StaffSection from "./staff-section";
import StaffOrderQueue, { type StaffOrder } from "../kitchen/queue";
type Item = { id: string; name: string; description: string; priceMinor: number; currency: string; available: boolean; modifierGroups: { id: string; name: string; options: { id: string; name: string; priceDeltaMinor: number; available: boolean }[] }[] };
type Category = { id: string; name: string; items: Item[] };
type Cafe = { id: string; name: string; membershipRole: "OWNER" | "MANAGER"; description: string; address: string; city: string; quiet: string; wifi: string; outdoorSeating: string; accessible: string; timezone: string; pickupEnabled: boolean; openingHours: { dayOfWeek: number; openMinute: number; closeMinute: number }[]; closures: { id: string; startsAt: Date | string; endsAt: Date | string; reason: string }[]; categories: Category[] };
type CompletedOrder = { id: string; updatedAt: Date | string; totalMinor: number; currency: string };
const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
const timeValue = (minute: number | undefined) => minute === undefined ? "09:00" : minute >= 1440 ? "00:00" : `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
const minuteValue = (value: FormDataEntryValue, end = false) => { const [hours, minutes] = String(value).split(":").map(Number); const minute = hours * 60 + minutes; return end && minute === 0 ? 1440 : minute; };

export default function Owner({ cafes, initialOrders = [], completedOrders = [] }: { cafes: Cafe[]; initialOrders?: StaffOrder[]; completedOrders?: CompletedOrder[] }) {
  const { locale, t } = useLanguage();
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  async function createCafe(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMsg("");
    const body = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const response = await fetch("/api/owner/cafes", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t("owner.createFailed"));
      setMsg(t("owner.createdDraft"));
      location.reload();
    } catch (error) { setMsg(error instanceof Error ? error.message : t("owner.createFailed")); }
    finally { setBusy(false); }
  }
  async function save(cafeId: string, body: unknown) {
    const r = await fetch(`/api/cafes/${cafeId}/manage`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const data = await r.json();
    setMsg(r.ok ? t("owner.saved") : data.error || t("owner.saveFailed"));
    if (r.ok) location.reload();
  }
  function values(form: HTMLFormElement) { return Object.fromEntries(new FormData(form)); }
  if (!cafes.length) return <section className="panel"><h2>{t("owner.createFirst")}</h2><p className="small">{t("owner.createHint")}</p>{msg && <p className="notice" role="status">{msg}</p>}<form onSubmit={createCafe}><label className="field">{t("owner.cafeName")}<input name="name" minLength={2} maxLength={120} required/></label><label className="field">{t("owner.slug")}<input name="slug" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" maxLength={80} required/></label><label className="field">{t("owner.address")}<input name="address" minLength={3} maxLength={250} required/></label><label className="field">{t("owner.city")}<input name="city" maxLength={100} required/></label><button className="btn" disabled={busy}>{busy ? t("owner.creating") : t("owner.createDraft")}</button></form></section>;
  return <>
    {msg && <p className="notice">{msg}</p>}
    {cafes.map(cafe => <section className="panel" key={cafe.id}>
      <h2>{cafe.name}</h2>
      <StaffSection cafeId={cafe.id} editable={cafe.membershipRole === "OWNER"}/>
      <form onSubmit={e => { e.preventDefault(); save(cafe.id, { action: "profile", ...values(e.currentTarget) }); }}>
        <label className="field">{t("owner.description")}<input name="description" defaultValue={cafe.description}/></label>
        <div className="detailgrid"><label className="field">{t("owner.address")}<input name="address" defaultValue={cafe.address}/></label><label className="field">{t("owner.city")}<input name="city" defaultValue={cafe.city}/></label></div>
        <div className="detailgrid">{([["quiet", "amenity.quiet"], ["wifi", "amenity.wifi"], ["outdoorSeating", "amenity.outdoor"], ["accessible", "amenity.accessible"]] as const).map(([field, messageKey]) => <label className="field" key={field}>{t(messageKey as MessageKey)}<select name={field} defaultValue={cafe[field]}>{(["YES", "NO", "UNKNOWN"] as const).map(v => <option key={v} value={v}>{t(v === "YES" ? "common.yes" : v === "NO" ? "common.no" : "common.unknown")}</option>)}</select></label>)}</div>
        <button className="btn">{t("owner.saveProfile")}</button>
      </form>
      <div className="panel">
        <h3>{t("owner.pickupHours")}</h3>
        <form className="orderrow" onSubmit={e => { e.preventDefault(); const data = values(e.currentTarget); save(cafe.id, { action: "pickupSettings", timezone: data.timezone, pickupEnabled: data.pickupEnabled === "true" }); }}>
          <label className="field">{t("owner.timezone")}<input name="timezone" defaultValue={cafe.timezone}/></label>
          <label className="field">{t("owner.pickup")}<select name="pickupEnabled" defaultValue={String(cafe.pickupEnabled)}><option value="true">{t("owner.accepting")}</option><option value="false">{t("owner.paused")}</option></select></label>
          <button className="btn secondary">{t("owner.savePickup")}</button>
        </form>
        {days.map((day, dayOfWeek) => {
          const hours = cafe.openingHours.find(value => value.dayOfWeek === dayOfWeek);
          return <form className="orderrow" key={day} onSubmit={e => { e.preventDefault(); const data = values(e.currentTarget); save(cafe.id, { action: "daySchedule", dayOfWeek, closed: data.closed === "true", openMinute: minuteValue(data.openTime), closeMinute: minuteValue(data.closeTime, true) }); }}>
            <strong>{t(`owner.days.${day}` as MessageKey)}</strong>
            <label className="field">{t("owner.closed")}<select name="closed" defaultValue={String(!hours)}><option value="false">{t("common.no")}</option><option value="true">{t("common.yes")}</option></select></label>
            <label className="field">{t("owner.opens")}<input name="openTime" type="time" defaultValue={timeValue(hours?.openMinute)}/></label>
            <label className="field">{t("owner.closes")}<input name="closeTime" type="time" defaultValue={timeValue(hours?.closeMinute ?? 1020)}/></label>
            <button className="btn secondary">{t("owner.saveDay")}</button>
          </form>;
        })}
        <h3>{t("owner.closures")}</h3>
        {cafe.closures.map(closure => <div className="orderrow" key={closure.id}><span>{new Date(closure.startsAt).toLocaleString(locale === "fa" ? "fa-IR" : "en-US")} – {new Date(closure.endsAt).toLocaleString(locale === "fa" ? "fa-IR" : "en-US")} {closure.reason}</span><button className="btn secondary" onClick={() => save(cafe.id, { action: "removeClosure", closureId: closure.id })}>{t("owner.remove")}</button></div>)}
          <form className="orderrow" onSubmit={e => { e.preventDefault(); const form = e.currentTarget; const data = values(form); save(cafe.id, { action: "closure", startsAt: new Date(String(data.startsAt)).toISOString(), endsAt: new Date(String(data.endsAt)).toISOString(), reason: data.reason || "" }); form.reset(); }}>
            <label className="field">{t("owner.starts")}<input name="startsAt" type="datetime-local" required/></label><label className="field">{t("owner.ends")}<input name="endsAt" type="datetime-local" required/></label><input name="reason" aria-label={t("owner.reasonOptional")} placeholder={t("owner.reasonOptional")}/><button className="btn secondary">{t("owner.addClosure")}</button>
        </form>
      </div>
      {cafe.categories.map(category => <div key={category.id}>
        <form className="sectionhead" onSubmit={e => { e.preventDefault(); save(cafe.id, { action: "category", categoryId: category.id, ...values(e.currentTarget) }); }}><input aria-label={t("owner.renameCategory")} name="name" defaultValue={category.name}/><button className="btn secondary">{t("owner.renameCategory")}</button></form>
        {category.items.map(item => <div key={item.id}>
          <form className="panel" onSubmit={e => { e.preventDefault(); save(cafe.id, { action: "item", itemId: item.id, ...values(e.currentTarget) }); }}>
            <label className="field">{t("owner.itemName")}<input name="name" defaultValue={item.name} required/></label>
            <label className="field">{t("owner.description")}<input name="description" defaultValue={item.description}/></label>
            <div className="orderrow"><select aria-label={t("owner.category")} name="categoryId" defaultValue={category.id}>{cafe.categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select><input aria-label={t("owner.price")} name="priceMinor" type="number" min="0" max="2147483647" defaultValue={item.priceMinor}/><input name="currency" aria-label={t("owner.currency")} defaultValue={item.currency} maxLength={3} pattern="[A-Z]{3}"/><label className="small"><input type="checkbox" name="available" value="true" defaultChecked={item.available}/> {t("owner.available")}</label><button className="btn secondary">{t("owner.saveItem")}</button></div>
          </form>
          {item.modifierGroups.map(group => <div key={group.id}><div className="small">{t("owner.modifierGroup")} {group.name}</div>{group.options.map(option => <form className="orderrow" key={option.id} onSubmit={e => { e.preventDefault(); save(cafe.id, { action: "option", optionId: option.id, ...values(e.currentTarget) }); }}><input aria-label={t("owner.optionName")} name="name" defaultValue={option.name}/><input aria-label={t("owner.priceDelta")} name="priceDeltaMinor" type="number" defaultValue={option.priceDeltaMinor}/><label className="small"><input type="checkbox" name="available" value="true" defaultChecked={option.available}/> {t("owner.available")}</label><button className="btn secondary">{t("owner.saveOption")}</button></form>)}</div>)}
          <form className="orderrow" onSubmit={e => { e.preventDefault(); const f = e.currentTarget; const data = values(f); const options = String(data.options).split(",").map(option => { const [name, rawDelta = "0"] = option.split("="); return { name: name.trim(), priceDeltaMinor: Number(rawDelta.trim()) }; }).filter(o => o.name && Number.isSafeInteger(o.priceDeltaMinor)); save(cafe.id, { action: "newModifiers", itemId: item.id, name: data.name, required: data.required === "true", maxSelect: Number(data.maxSelect), options }); f.reset(); }}>
            <input name="name" aria-label={t("owner.modifierGroup")} placeholder={t("owner.modifierGroupPlaceholder")} required/><input name="options" aria-label={t("owner.optionsPlaceholder")} placeholder={t("owner.optionsPlaceholder")} required/><select aria-label={t("owner.chooseMax")} name="maxSelect"><option value="1">{t("owner.chooseOne")}</option><option value="2">{t("owner.chooseTwo")}</option></select><label className="small"><input type="checkbox" name="required" value="true"/> {t("owner.required")}</label><button className="btn secondary">{t("owner.addModifiers")}</button>
          </form>
        </div>)}
      </div>)}
      <form className="orderrow" onSubmit={e => { e.preventDefault(); const f = e.currentTarget; save(cafe.id, { action: "newCategory", ...values(f) }); f.reset(); }}><input name="name" aria-label={t("owner.newCategory")} placeholder={t("owner.newCategory")} required/><button className="btn secondary">{t("owner.addCategory")}</button></form>
      {cafe.categories.length > 0 && <form className="orderrow" onSubmit={e => { e.preventDefault(); const f = e.currentTarget; save(cafe.id, { action: "newItem", ...values(f) }); f.reset(); }}><select aria-label={t("owner.category")} name="categoryId" required>{cafe.categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select><input name="name" aria-label={t("owner.itemName")} placeholder={t("owner.itemName")} required/><input name="priceMinor" aria-label={t("owner.price")} type="number" min="0" max="2147483647" placeholder={t("owner.price")} required/><input name="currency" defaultValue="IRR" aria-label={t("owner.currency")} maxLength={3} pattern="[A-Z]{3}"/><button className="btn">{t("owner.addItem")}</button></form>}
    </section>)}
    {cafes.some(cafe => cafe.membershipRole === "OWNER" || cafe.membershipRole === "MANAGER") && <>
      <section className="panel"><h2>{t("orders.subtitle")}</h2><StaffOrderQueue initialOrders={initialOrders} hideCompleted/></section>
      <section className="panel" aria-labelledby="completed-orders-heading">
        <h2 id="completed-orders-heading">{t("owner.completed.title")}</h2>
        {completedOrders.length === 0 ? <p className="empty">{t("owner.completed.empty")}</p> : completedOrders.map(order => <article className="orderrow" key={order.id}>
          <span>{t("owner.completed.order")}: <bdi dir="ltr">{order.id}</bdi></span>
          <span>{t("owner.completed.time")}: {new Date(order.updatedAt).toLocaleString(locale === "fa" ? "fa-IR" : "en-US")}</span>
          <strong>{t("owner.completed.total")}: {new Intl.NumberFormat(locale === "fa" ? "fa-IR" : "en-US").format(order.totalMinor)} {order.currency}</strong>
          <a className="btn secondary" href={`/receipts/${encodeURIComponent(order.id)}`}>{t("receipt.view")}</a>
        </article>)}
      </section>
    </>}
  </>;
}
