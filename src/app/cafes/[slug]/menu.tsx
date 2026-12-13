"use client";

import { useState } from "react";
type Option = { id: string; name: string; priceDeltaMinor: number };
type Group = { id: string; name: string; required: boolean; minSelect: number; maxSelect: number; options: Option[] };
type Item = { id: string; name: string; description: string; priceMinor: number; modifierGroups: Group[] };
type Category = { id: string; name: string; items: Item[] };
const money = (n: number) => `${new Intl.NumberFormat("en-US").format(n)} IRR`;

export default function CafeMenu({ cafeId, categories }: { cafeId: string; categories: Category[] }) {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [modifiers, setModifiers] = useState<Record<string, string[]>>({});
  const [msg, setMsg] = useState("");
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
    const lines = categories.flatMap(category => category.items.filter(item => (counts[item.id] || 0) > 0).map(item => ({ itemId: item.id, quantity: counts[item.id], modifiers: modifiers[item.id] || [] })));
    if (!lines.length) { setMsg("Add at least one item to your order."); return; }
    const key = crypto.randomUUID();
    const quoteResponse = await fetch("/api/orders", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "quote", cafeId, lines }) });
    if (quoteResponse.status === 401) { location.href = "/login"; return; }
    const quote = await quoteResponse.json();
    if (!quoteResponse.ok) {
      if (quote.code === "AVAILABILITY_CHANGED" && confirm("Menu availability changed. Reload the menu to review what is available?")) location.reload();
      else setMsg(quote.error);
      return;
    }
    if (!confirm(`Pickup order · ${money(quote.total)}\n\nReview the current prices and confirm?`)) return;
    const submit = (expectedTotal: number) => fetch("/api/orders", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "create", cafeId, lines, idempotencyKey: key, expectedTotal }) });
    let response = await submit(quote.total);
    let result = await response.json();
    if (response.status === 409 && result.code === "PRICE_CHANGED" && result.details?.total !== undefined) {
      const updatedTotal = result.details.total as number;
      if (confirm(`The price changed. The updated pickup total is ${money(updatedTotal)}. Review and place this order at the new price?`)) {
        response = await submit(updatedTotal);
        result = await response.json();
      }
    }
    if (response.ok) location.href = "/orders";
    else if (result.code === "AVAILABILITY_CHANGED" && confirm("Menu availability changed. Reload the menu to review what is available?")) location.reload();
    else setMsg(result.error || "Order could not be submitted.");
  }

  return <div className="detailgrid">
    <section>{categories.map(category => <div key={category.id}>
      <div className="sectionhead"><h2>{category.name}</h2></div>
      {category.items.length ? category.items.map(item => <article className="menurow" key={item.id}>
        <div style={{ flex: 1 }}><h3>{item.name}</h3><p>{item.description}</p>
          {item.modifierGroups.map(group => <div className="field" key={group.id}><span>{group.name} {group.required && <span className="small">Required</span>}</span>
            {group.maxSelect === 1 ? <select value={(modifiers[item.id] || []).find(id => group.options.some(option => option.id === id)) || ""} onChange={event => choose(item.id, group, event.target.value, Boolean(event.target.value))}><option value="">Choose…</option>{group.options.map(option => <option key={option.id} value={option.id}>{option.name}{option.priceDeltaMinor ? ` (+${money(option.priceDeltaMinor)})` : ""}</option>)}</select> : group.options.map(option => <label className="small" key={option.id}><input type="checkbox" checked={(modifiers[item.id] || []).includes(option.id)} onChange={event => choose(item.id, group, option.id, event.target.checked)}/>{option.name}{option.priceDeltaMinor ? ` (+${money(option.priceDeltaMinor)})` : ""}</label>)}
          </div>)}
        </div>
        <div style={{ textAlign: "right" }}><div className="price">{money(item.priceMinor)}</div><div className="qty" style={{ marginTop: 10 }}><button onClick={() => setCounts(v => ({ ...v, [item.id]: Math.max(0, (v[item.id] || 0) - 1) }))}>−</button><span>{counts[item.id] || 0}</span><button onClick={() => setCounts(v => ({ ...v, [item.id]: Math.min(20, (v[item.id] || 0) + 1) }))}>+</button></div></div>
      </article>) : <div className="small">Menu items coming soon.</div>}
    </div>)}</section>
    <aside><div className="panel"><div className="eyebrow">Your visit</div><h2>Pickup order</h2><p className="small">Pay at the café when you collect. Your final price is confirmed before you place the order.</p>{msg && <p className="notice error">{msg}</p>}<button className="btn" style={{ width: "100%" }} onClick={checkout}>Review & place order</button></div><div className="panel"><h2>Getting here</h2><p className="small">Directions open in a new tab from the café details above.</p></div></aside>
  </div>;
}
