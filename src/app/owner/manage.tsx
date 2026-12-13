"use client";

import { useState } from "react";
type Item = { id: string; name: string; description: string; priceMinor: number; available: boolean; modifierGroups: { id: string; name: string; options: { id: string; name: string; priceDeltaMinor: number; available: boolean }[] }[] };
type Category = { id: string; name: string; items: Item[] };
type Cafe = { id: string; name: string; description: string; address: string; city: string; quiet: string; wifi: string; outdoorSeating: string; accessible: string; categories: Category[] };

export default function Owner({ cafes }: { cafes: Cafe[] }) {
  const [msg, setMsg] = useState("");
  async function save(cafeId: string, body: unknown) {
    const r = await fetch(`/api/cafes/${cafeId}/manage`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const data = await r.json();
    setMsg(r.ok ? "Saved successfully." : data.error || "Save failed.");
    if (r.ok) location.reload();
  }
  function values(form: HTMLFormElement) { return Object.fromEntries(new FormData(form)); }
  return <>
    {msg && <p className="notice">{msg}</p>}
    {cafes.map(cafe => <section className="panel" key={cafe.id}>
      <h2>{cafe.name}</h2>
      <form onSubmit={e => { e.preventDefault(); save(cafe.id, { action: "profile", ...values(e.currentTarget) }); }}>
        <label className="field">Description<input name="description" defaultValue={cafe.description}/></label>
        <div className="detailgrid"><label className="field">Address<input name="address" defaultValue={cafe.address}/></label><label className="field">City<input name="city" defaultValue={cafe.city}/></label></div>
        <div className="detailgrid">{([["quiet", "Quiet"], ["wifi", "Wi-Fi"], ["outdoorSeating", "Outdoor seating"], ["accessible", "Accessible"]] as const).map(([field, label]) => <label className="field" key={field}>{label}<select name={field} defaultValue={cafe[field]}>{["YES", "NO", "UNKNOWN"].map(v => <option key={v}>{v}</option>)}</select></label>)}</div>
        <button className="btn">Save profile</button>
      </form>
      {cafe.categories.map(category => <div key={category.id}>
        <form className="sectionhead" onSubmit={e => { e.preventDefault(); save(cafe.id, { action: "category", categoryId: category.id, ...values(e.currentTarget) }); }}><input name="name" defaultValue={category.name}/><button className="btn secondary">Rename category</button></form>
        {category.items.map(item => <div key={item.id}>
          <form className="panel" onSubmit={e => { e.preventDefault(); save(cafe.id, { action: "item", itemId: item.id, ...values(e.currentTarget) }); }}>
            <label className="field">Item name<input name="name" defaultValue={item.name} required/></label>
            <label className="field">Description<input name="description" defaultValue={item.description}/></label>
            <div className="orderrow"><select name="categoryId" defaultValue={category.id}>{cafe.categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select><input name="priceMinor" type="number" min="0" defaultValue={item.priceMinor}/><label className="small"><input type="checkbox" name="available" value="true" defaultChecked={item.available}/> Available</label><button className="btn secondary">Save item</button></div>
          </form>
          {item.modifierGroups.map(group => <div key={group.id}><div className="small">Modifier group: {group.name}</div>{group.options.map(option => <form className="orderrow" key={option.id} onSubmit={e => { e.preventDefault(); save(cafe.id, { action: "option", optionId: option.id, ...values(e.currentTarget) }); }}><input name="name" defaultValue={option.name}/><input name="priceDeltaMinor" type="number" defaultValue={option.priceDeltaMinor}/><label className="small"><input type="checkbox" name="available" value="true" defaultChecked={option.available}/> Available</label><button className="btn secondary">Save option</button></form>)}</div>)}
          <form className="orderrow" onSubmit={e => { e.preventDefault(); const f = e.currentTarget; const data = values(f); const options = String(data.options).split(",").map(option => { const [name, rawDelta = "0"] = option.split("="); return { name: name.trim(), priceDeltaMinor: Number(rawDelta.trim()) }; }).filter(o => o.name && Number.isSafeInteger(o.priceDeltaMinor)); save(cafe.id, { action: "newModifiers", itemId: item.id, name: data.name, required: data.required === "true", maxSelect: Number(data.maxSelect), options }); f.reset(); }}>
            <input name="name" placeholder="Modifier group" required/><input name="options" placeholder="Oat=5000, Almond=7000" required/><select name="maxSelect"><option value="1">Choose one</option><option value="2">Choose up to two</option></select><label className="small"><input type="checkbox" name="required" value="true"/> Required</label><button className="btn secondary">Add modifiers</button>
          </form>
        </div>)}
      </div>)}
      <form className="orderrow" onSubmit={e => { e.preventDefault(); const f = e.currentTarget; save(cafe.id, { action: "newCategory", ...values(f) }); f.reset(); }}><input name="name" placeholder="New menu category" required/><button className="btn secondary">Add category</button></form>
      {cafe.categories.length > 0 && <form className="orderrow" onSubmit={e => { e.preventDefault(); const f = e.currentTarget; save(cafe.id, { action: "newItem", ...values(f) }); f.reset(); }}><select name="categoryId" required>{cafe.categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select><input name="name" placeholder="Item name" required/><input name="priceMinor" type="number" min="0" placeholder="Price in IRR" required/><button className="btn">Add item</button></form>}
    </section>)}
  </>;
}
