"use client";
import { useState } from "react";
type Cafe = { id: string; name: string; slug: string; city: string; address: string; published: boolean; verified: boolean };
export default function Admin({ cafes }: { cafes: Cafe[] }) {
  const [message, setMessage] = useState("");
  async function verify(cafe: Cafe, verified: boolean) {
    const response = await fetch(`/api/admin/cafes/${cafe.id}/verify`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ verified }) });
    const result = await response.json();
    setMessage(response.ok ? "Verification state saved and audited." : result.error || "Update failed.");
    if (response.ok) location.reload();
  }
  return <>{message && <p className="notice">{message}</p>}{cafes.map(cafe => <article className="panel" key={cafe.id}><div className="cardfoot"><div><h2>{cafe.name}</h2><p className="small">{cafe.address} · {cafe.city} · /{cafe.slug}</p></div><span className="status">{cafe.verified ? "VERIFIED" : "UNVERIFIED"}</span></div><p className="small">{cafe.published ? "Published" : "Draft"}</p>{cafe.verified ? <button className="btn secondary" onClick={() => verify(cafe, false)}>Revoke verification</button> : <button className="btn" onClick={() => verify(cafe, true)}>Verify café</button>}</article>)}</>;
}
