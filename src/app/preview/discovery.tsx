"use client";

import Link from "next/link";
import { Heart, MapPin, Star } from "lucide-react";
import { useState, type FormEvent } from "react";
import styles from "./preview.module.css";

export type Copy = (en: string, fa: string) => string;
export type Notify = (en: string, fa: string) => void;

const cafes = [
  { id: "roshan-house", name: "Roshan House", neighborhood: ["Keshavarz Boulevard", "بلوار کشاورز"], traits: ["quiet", "wifi"], x: 31, y: 58, scores: [5, 5, 4] },
  { id: "blue-door", name: "Blue Door Coffee", neighborhood: ["Hafez Street", "خیابان حافظ"], traits: ["outdoor", "wifi"], x: 68, y: 34, scores: [5, 4, 5, 5] },
] as const;
const tastes = [
  { id: "quiet", en: "Quiet", fa: "آرام" },
  { id: "wifi", en: "Wi-Fi", fa: "وای‌فای" },
  { id: "outdoor", en: "Outdoor seating", fa: "فضای باز" },
] as const;
type Taste = typeof tastes[number]["id"];
type Review = { cafe: string; author: string; rating: number; en: string; fa: string; own?: boolean };

export default function Discovery({ copy, notify }: { copy: Copy; notify: Notify }) {
  const [favorites, setFavorites] = useState<string[]>([]);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [boostFavorites, setBoostFavorites] = useState(false);
  const [preferred, setPreferred] = useState<Taste[]>(["quiet"]);
  const [active, setActive] = useState<string>(cafes[0].id);
  const [zoom, setZoom] = useState(1);
  const [reviews, setReviews] = useState<Review[]>([
    { cafe: "roshan-house", author: "Niloofar", rating: 5, en: "Quiet before noon and plenty of space to read.", fa: "قبل از ظهر آرام است و برای مطالعه جای کافی دارد." },
    { cafe: "blue-door", author: "Arman", rating: 5, en: "The courtyard is lovely in the late afternoon.", fa: "حیاط کافه در اواخر بعدازظهر دلنشین است." },
  ]);
  const [claim, setClaim] = useState(false);
  const [rsvp, setRsvp] = useState(false);
  const [reservation, setReservation] = useState("");
  const [range, setRange] = useState("7");
  const selectedCafe = cafes.find(cafe => cafe.id === active) ?? cafes[0];
  const matches = (cafe: typeof cafes[number]) => preferred.filter(taste => cafe.traits.some(trait => trait === taste));
  const score = (cafe: typeof cafes[number]) => matches(cafe).length + (boostFavorites && favorites.includes(cafe.id) ? 2 : 0);
  const shownCafes = [...cafes].filter(cafe => !favoritesOnly || favorites.includes(cafe.id))
    .sort((a, b) => score(b) - score(a));

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = String(data.get("review") ?? "").trim();
    if (!text) return;
    setReviews(current => [{ cafe: active, author: "", own: true, rating: Number(data.get("rating")), en: text, fa: text }, ...current]);
    event.currentTarget.reset();
  }

  return <section id="discovery" className={styles.section} aria-labelledby="discovery-title">
    <div className="sectionhead"><div><h2 id="discovery-title">{copy("Find your next café", "کافه بعدی‌تان را پیدا کنید")}</h2>
      <p>{copy("Recommendations rank sample cafés by the preferences you select.", "پیشنهادها، کافه‌های نمونه را بر اساس ترجیح‌های شما مرتب می‌کنند.")}</p></div>
      <Link className="btn secondary" href="/">{copy("Live catalog", "فهرست واقعی کافه‌ها")}</Link>
    </div>
    <div className={styles.columns}>
      <article className="panel">
        <h3>{copy("Personalize recommendations", "شخصی‌سازی پیشنهادها")}</h3>
        <div className="order-actions">
          {tastes.map(taste => <button key={taste.id} type="button" className={`chip ${preferred.includes(taste.id) ? "active" : ""}`} aria-pressed={preferred.includes(taste.id)}
            onClick={() => setPreferred(current => current.includes(taste.id) ? current.filter(id => id !== taste.id) : [...current, taste.id])}>{copy(taste.en, taste.fa)}</button>)}
          <button type="button" className="chip" aria-pressed={favoritesOnly} onClick={() => setFavoritesOnly(!favoritesOnly)}>{copy("Favorites only", "فقط علاقه‌مندی‌ها")}</button>
        </div>
        <label className="field"><span><input type="checkbox" checked={boostFavorites} onChange={event => setBoostFavorites(event.target.checked)}/> {copy("Rank my favorites higher", "اولویت بیشتر برای علاقه‌مندی‌ها")}</span></label>
        {shownCafes.length === 0 && <p className="small">{copy("Save a café to see it here.", "یک کافه را ذخیره کنید تا اینجا نمایش داده شود.")}</p>}
        {shownCafes.map(cafe => {
          const saved = favorites.includes(cafe.id);
          const scores = [...cafe.scores, ...reviews.filter(entry => entry.cafe === cafe.id && entry.own).map(entry => entry.rating)];
          return <div className="orderrow" key={cafe.id}>
            <div><button className="nav-button" type="button" aria-pressed={active === cafe.id} onClick={() => setActive(cafe.id)}><strong>{cafe.name}</strong></button>
              <div className="small">{copy(cafe.neighborhood[0], cafe.neighborhood[1])} · <Star size={13} aria-hidden="true"/> {(scores.reduce((total, value) => total + value, 0) / scores.length).toFixed(1)}</div>
              <div className="small">{copy("Matching preferences", "ترجیح‌های منطبق")} · {matches(cafe).length}</div>
            </div>
            <button type="button" className="chip" aria-label={`${copy("Favorite", "علاقه‌مندی")} ${cafe.name}`} aria-pressed={saved}
              onClick={() => setFavorites(current => saved ? current.filter(id => id !== cafe.id) : [...current, cafe.id])}><Heart size={16} fill={saved ? "currentColor" : "none"} aria-hidden="true"/></button>
          </div>;
        })}
      </article>
      <article className="panel">
        <h3>{copy("Tehran café map", "نقشه کافه‌های تهران")}</h3>
        <div className={styles.map} aria-label={copy("Illustrative map of sample cafés", "نقشه نمونه کافه‌ها")}>
          <div className={styles.mapScene} style={{ backgroundSize: `${52 * zoom}px ${38 * zoom}px, ${75 * zoom}px ${58 * zoom}px` }}>
            {cafes.map(cafe => <button key={cafe.id} type="button" className={`chip ${active === cafe.id ? "active" : ""}`} aria-pressed={active === cafe.id}
              style={{ left: `${50 + (cafe.x - 50) * zoom}%`, top: `${50 + (cafe.y - 50) * zoom}%` }}
              onClick={() => setActive(cafe.id)}><MapPin size={15} aria-hidden="true"/>{cafe.name}</button>)}
          </div>
          <div className={styles.zoom}>
            <button className="chip" type="button" aria-label={copy("Zoom out", "کوچک‌نمایی")} disabled={zoom === 1} onClick={() => setZoom(value => value - .25)}>−</button>
            <button className="chip" type="button" aria-label={copy("Zoom in", "بزرگ‌نمایی")} disabled={zoom === 1.5} onClick={() => setZoom(value => value + .25)}>+</button>
          </div>
        </div>
        <p className="small">{selectedCafe.name} · {copy(selectedCafe.neighborhood[0], selectedCafe.neighborhood[1])}</p>
      </article>
      <article className="panel">
        <h3>{copy("Reviews", "نظرها")} · {selectedCafe.name}</h3>
        <ul className={styles.list}>{reviews.filter(entry => entry.cafe === active).map((entry, index) =>
          <li key={index}><strong>{entry.own ? copy("You", "شما") : entry.author} · {entry.rating}/5</strong><p>{copy(entry.en, entry.fa)}</p></li>)}</ul>
        <form onSubmit={review}>
          <label className="field">{copy("Rating", "امتیاز")}<select name="rating" defaultValue="5">{[5, 4, 3, 2, 1].map(score => <option key={score}>{score}</option>)}</select></label>
          <label className="field">{copy("Your review", "نظر شما")}<textarea name="review" maxLength={240} required rows={2}/></label>
          <button className="btn">{copy("Post review", "ثبت نظر")}</button>
        </form>
      </article>
      <article className="panel">
        <h3>{copy("Promotions & events", "تخفیف‌ها و رویدادها")}</h3>
        <div className="orderrow"><div><strong>{copy("Roshan House · 15% off filter coffee", "روشان هاوس · ۱۵٪ تخفیف قهوه دمی")}</strong><div className="small">{copy("Weekday mornings", "صبح روزهای کاری")}</div></div>
          <button className="btn secondary" type="button" disabled={claim} onClick={() => { setClaim(true); notify("Promotion saved in your demo inbox.", "تخفیف در صندوق اعلان دموی شما ذخیره شد."); }}>{claim ? "FILTER15" : copy("Reveal code", "نمایش کد")}</button></div>
        <div className="orderrow"><div><strong>{copy("Blue Door · Coffee tasting", "بلو دور · چشیدن قهوه")}</strong><div className="small">{copy("Saturday · 4 PM", "شنبه · ساعت ۱۶")}</div></div>
          <button className="btn secondary" type="button" aria-pressed={rsvp} onClick={() => {
            if (!rsvp) notify("Coffee tasting RSVP confirmed in preview.", "حضور شما در رویداد نمونه ثبت شد.");
            setRsvp(!rsvp);
          }}>{rsvp ? copy("Cancel RSVP", "لغو حضور") : copy("RSVP", "ثبت حضور")}</button></div>
        <h3 className={styles.subhead}>{copy("Reserve a table", "رزرو میز")} · {selectedCafe.name}</h3>
        <form onSubmit={event => {
          event.preventDefault();
          const fields = new FormData(event.currentTarget);
          setReservation(`${selectedCafe.name} · ${fields.get("day")} · ${fields.get("time")} · ${fields.get("party")}`);
          notify("Demo reservation recorded.", "رزرو نمونه ثبت شد.");
        }}>
          <div className={styles.fields}>
            <label className="field">{copy("Date", "تاریخ")}<input name="day" type="date" required/></label>
            <label className="field">{copy("Time", "ساعت")}<input name="time" type="time" required/></label>
            <label className="field">{copy("Guests", "مهمان")}<input name="party" type="number" min="1" max="8" defaultValue="2" required/></label>
          </div>
          <button className="btn">{copy("Reserve in preview", "رزرو آزمایشی")}</button>
        </form>
        {reservation && <p className="notice" role="status">{reservation}</p>}
      </article>
      <article className={`panel ${styles.full}`}>
        <h3>{copy("Owner analytics · sample café", "تحلیل مالک · کافه نمونه")}</h3>
        <label className="field">{copy("Date range", "بازه زمانی")}<select value={range} onChange={event => setRange(event.target.value)}><option value="7">{copy("Last 7 days", "۷ روز گذشته")}</option><option value="30">{copy("Last 30 days", "۳۰ روز گذشته")}</option></select></label>
        <div className={styles.metrics}>
          <div><strong>{range === "7" ? 128 : 514}</strong><span>{copy("Menu views", "بازدید منو")}</span></div>
          <div><strong>{range === "7" ? 46 : 182}</strong><span>{copy("Pickup orders", "سفارش بیرون‌بر")}</span></div>
          <div><strong>{range === "7" ? 12 : 39}</strong><span>{copy("Repeat customers", "مشتری بازگشتی")}</span></div>
        </div>
      </article>
    </div>
  </section>;
}
