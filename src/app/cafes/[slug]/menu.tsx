"use client";

import { useEffect, useRef, useState } from "react";
import { useLanguage } from "../../language-provider";
import { formatMessage } from "@/lib/i18n";
type Option = { id: string; name: string; priceDeltaMinor: number };
type Group = { id: string; name: string; required: boolean; minSelect: number; maxSelect: number; options: Option[] };
type Item = { id: string; name: string; description: string; priceMinor: number; currency: string; modifierGroups: Group[] };
type Category = { id: string; name: string; items: Item[] };
type Line = { itemId: string; quantity: number; modifiers: string[] };
type Cart = { cafeId: string; revision: number; lines: Line[]; checkedOut: boolean; currency?: string; subtotal?: number; total?: number; quoteHash?: string };
export default function CafeMenu({ cafeId, categories }: { cafeId: string; categories: Category[] }) {
  const { locale, t } = useLanguage();
  const translateRef = useRef(t);
  translateRef.current = t;
  const money = (amount: number, currency = "IRR") => `${new Intl.NumberFormat(locale === "fa" ? "fa-IR" : "en-US").format(amount)} ${currency}`;
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [modifiers, setModifiers] = useState<Record<string, string[]>>({});
  const [msg, setMsg] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [cartCheckedOut, setCartCheckedOut] = useState(false);
  const hydrated = useRef(false);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const cartKey = useRef<{ revision: number; key: string } | null>(null);

  function linesFrom(nextCounts: Record<string, number>, nextModifiers: Record<string, string[]>): Line[] {
    return categories.flatMap(category => category.items.filter(item => (nextCounts[item.id] || 0) > 0).map(item => ({ itemId: item.id, quantity: nextCounts[item.id], modifiers: nextModifiers[item.id] || [] })));
  }

  async function save(lines: Line[]): Promise<Cart | null> {
    await saveQueue.current.catch(() => undefined);
    const response = await fetch("/api/orders", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "cart", cafeId, lines }) });
    const data = await response.json();
    if (response.status === 401) { location.href = "/login"; return null; }
    if (!response.ok) throw new Error(data.error || t("menu.cartSaveFailed"));
    const cart = data as Cart;
    setCartCheckedOut(cart.checkedOut);
    if (cartKey.current?.revision !== cart.revision) cartKey.current = { revision: cart.revision, key: crypto.randomUUID() };
    return cart;
  }

  useEffect(() => {
    let active = true;
    fetch("/api/orders").then(async response => {
      const data = await response.json();
      if (!active) return;
      if (response.status === 401) { hydrated.current = true; return; }
      if (!response.ok) setMsg(data.error || translateRef.current("menu.cartLoadFailed"));
      const cart = data.cart as Cart | null;
      setCartCheckedOut(Boolean(cart?.checkedOut));
      if (cart && cart.cafeId === cafeId) {
        setCounts(Object.fromEntries(cart.lines.map(line => [line.itemId, line.quantity])));
        setModifiers(Object.fromEntries(cart.lines.map(line => [line.itemId, line.modifiers])));
        if (cart.quoteHash) cartKey.current = { revision: cart.revision, key: crypto.randomUUID() };
        if (cart.checkedOut) setMsg(translateRef.current("menu.alreadyPlaced"));
      } else if (cart?.lines.length) setMsg(translateRef.current("menu.otherCafe"));
      hydrated.current = true;
    }).catch(() => { if (active) hydrated.current = true; });
    return () => { active = false; };
  }, [cafeId]);

  useEffect(() => {
    if (!hydrated.current) return;
    const lines = linesFrom(counts, modifiers);
    const timer = setTimeout(() => {
      saveQueue.current = saveQueue.current.catch(() => undefined).then(async () => {
        const response = await fetch("/api/orders", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "cart", cafeId, lines }) });
        const data = await response.json();
        if (response.status === 401) return;
        if (!response.ok) { setMsg(data.error || translateRef.current("menu.cartSaveFailed")); return; }
        const cart = data as Cart;
        if (cartKey.current?.revision !== cart.revision) cartKey.current = { revision: cart.revision, key: crypto.randomUUID() };
      }).catch(() => setMsg(translateRef.current("menu.cartSaveTryAgain")));
    }, 250);
    return () => clearTimeout(timer);
  }, [counts, modifiers, cafeId]);

  function choose(itemId: string, group: Group, optionId: string, checked: boolean) {
    setModifiers(current => {
      const selected = current[itemId] || [];
      const groupIds = new Set(group.options.map(option => option.id));
      const withinGroup = selected.filter(id => groupIds.has(id));
      const remaining = selected.filter(id => !groupIds.has(id));
      const next = group.maxSelect === 1 ? (checked && optionId ? [optionId] : []) : checked ? [...withinGroup, optionId].slice(-group.maxSelect) : withinGroup.filter(id => id !== optionId);
      return { ...current, [itemId]: [...remaining, ...next] };
    });
  }

  async function checkout() {
    if (submitting) return;
    const lines = linesFrom(counts, modifiers);
    if (!lines.length) { setMsg(t("menu.addOne")); return; }
    setSubmitting(true);
    setMsg("");
    try {
      let cart = await save(lines);
      if (!cart) return;
      if (!cart.quoteHash || cart.total === undefined || !cart.currency) throw new Error(t("menu.reviewFirst"));
      if (!confirm(formatMessage("menu.confirmPickup", locale, { total: money(cart.total, cart.currency) }))) return;
      const key = cartKey.current?.revision === cart.revision ? cartKey.current.key : crypto.randomUUID();
      const submit = (quoteHash: string) => fetch("/api/orders", {
        method: "POST",
        headers: { "content-type": "application/json", "Idempotency-Key": key },
        body: JSON.stringify({ action: "create", cartRevision: cart!.revision, quoteHash, paymentMethod: "CASH_AT_COUNTER" }),
      });
      let response = await submit(cart.quoteHash);
      let result = await response.json();
      if (response.status === 409 && result.code === "PRICE_CHANGED" && result.details?.quoteHash && result.details?.total !== undefined) {
        const details = result.details as { quoteHash: string; total: number; currency: string; lines: { name: string; quantity: number; unit: number }[] };
        const summary = details.lines.map(line => `${line.quantity} × ${line.name}: ${money(line.unit, details.currency)}`).join("\n");
        const confirmation = formatMessage("menu.priceChanged", locale, { summary, total: money(details.total, details.currency) });
        if (confirm(confirmation)) response = await submit(details.quoteHash);
        else return;
        result = await response.json();
      }
      if (response.ok) location.href = "/orders";
      else if (result.code === "AVAILABILITY_CHANGED" && confirm(t("menu.availabilityChanged"))) location.reload();
      else if (result.code === "CASH_AT_COUNTER_UNAVAILABLE") setMsg(t("menu.cashUnavailable"));
      else if (result.code === "PAYMENT_PROVIDER_UNAVAILABLE" || result.code === "ONLINE_PAYMENT_UNAVAILABLE") setMsg(t("menu.onlineUnavailable"));
      else setMsg(result.error || t("menu.orderFailed"));
    } catch (error) {
      setMsg(error instanceof Error ? error.message : t("menu.orderFailed"));
    } finally {
      setSubmitting(false);
    }
  }

  function startNewOrder() {
    setCounts({});
    setModifiers({});
    setCartCheckedOut(false);
    setMsg("");
  }

  return <div className="detailgrid">
    <section>{categories.map(category => <div key={category.id}>
      <div className="sectionhead"><h2>{category.name}</h2></div>
      {category.items.length ? category.items.map(item => <article className="menurow" key={item.id}>
        <div style={{ flex: 1 }}><h3>{item.name}</h3><p>{item.description}</p>
          {item.modifierGroups.map(group => <div className="field" key={group.id}><span>{group.name} {group.required && <span className="small">{t("menu.required")}</span>}</span>
            {group.maxSelect === 1 ? <select aria-label={group.name} value={(modifiers[item.id] || []).find(id => group.options.some(option => option.id === id)) || ""} onChange={event => choose(item.id, group, event.target.value, Boolean(event.target.value))}><option value="">{t("menu.choose")}</option>{group.options.map(option => <option key={option.id} value={option.id}>{option.name}{option.priceDeltaMinor ? ` (+${money(option.priceDeltaMinor, item.currency)})` : ""}</option>)}</select> : group.options.map(option => <label className="small" key={option.id}><input type="checkbox" checked={(modifiers[item.id] || []).includes(option.id)} onChange={event => choose(item.id, group, option.id, event.target.checked)}/>{option.name}{option.priceDeltaMinor ? ` (+${money(option.priceDeltaMinor, item.currency)})` : ""}</label>)}
          </div>)}
        </div>
        <div className="menu-price-column"><div className="price">{money(item.priceMinor, item.currency)}</div><div className="qty" style={{ marginTop: 10 }}><button aria-label={formatMessage("menu.decrease", locale, { item: item.name })} onClick={() => setCounts(value => ({ ...value, [item.id]: Math.max(0, (value[item.id] || 0) - 1) }))}>−</button><span>{counts[item.id] || 0}</span><button aria-label={formatMessage("menu.increase", locale, { item: item.name })} onClick={() => setCounts(value => ({ ...value, [item.id]: Math.min(20, (value[item.id] || 0) + 1) }))}>+</button></div></div>
      </article>) : <div className="small">{t("menu.comingSoon")}</div>}
    </div>)}</section>
    <aside><div className="panel"><div className="eyebrow">{t("menu.visit")}</div><h2>{t("menu.pickup")}</h2><p className="small">{t("menu.payAtCafe")}</p>{msg && <p className="notice error">{msg}</p>}{cartCheckedOut && <button className="btn secondary" style={{ width: "100%", marginBottom: 8 }} onClick={startNewOrder}>{t("menu.newOrder")}</button>}<button className="btn" style={{ width: "100%" }} disabled={submitting} onClick={checkout}>{submitting ? t("menu.submitting") : t("menu.reviewPlace")}</button></div><div className="panel"><h2>{t("menu.gettingHere")}</h2><p className="small">{t("menu.directionsHint")}</p></div></aside>
  </div>;
}
