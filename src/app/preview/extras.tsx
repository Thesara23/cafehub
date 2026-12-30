"use client";

import { useState } from "react";
import type { Copy, Notify } from "./discovery";
import styles from "./preview.module.css";

export type DemoNotice = { id: string; en: string; fa: string; read: boolean };

export function Notifications({ copy, notices, markRead, notify }: {
  copy: Copy; notices: DemoNotice[]; markRead: () => void; notify: Notify;
}) {
  const [channels, setChannels] = useState({ inApp: true, push: false, email: false });
  const [delivery, setDelivery] = useState<string[]>([]);
  const options = [
    { id: "inApp", en: "In-app alerts", fa: "اعلان در برنامه" },
    { id: "push", en: "Push notifications", fa: "اعلان دستگاه" },
    { id: "email", en: "Workflow email", fa: "ایمیل رویدادها" },
  ] as const;
  const enabled = options.filter(option => channels[option.id]);

  return <section id="notifications" className={styles.section} aria-labelledby="notification-title">
    <div className="sectionhead"><h2 id="notification-title">{copy("Notifications", "اعلان‌ها")}</h2></div>
    <div className={styles.columns}>
      <article className="panel">
        <h3>{copy("Inbox", "صندوق اعلان")}</h3>
        <button className="btn secondary" type="button" disabled={notices.every(notice => notice.read)} onClick={markRead}>{copy("Mark all as read", "خواندن همه")}</button>
        <ul className={styles.list} aria-live="polite">{notices.map(notice => <li key={notice.id}>{copy(notice.en, notice.fa)}
          {!notice.read && <span className="tag">{copy("New", "جدید")}</span>}
        </li>)}</ul>
      </article>
      <article className="panel">
        <h3>{copy("Delivery preferences", "تنظیمات دریافت")}</h3>
        <div className={styles.checks}>{options.map(option => <label key={option.id}>
          <input type="checkbox" checked={channels[option.id]} onChange={event => setChannels({ ...channels, [option.id]: event.target.checked })}/> {copy(option.en, option.fa)}
        </label>)}</div>
        <p className="small">{copy("Preview the order-ready workflow. Push and email delivery are simulated.", "فرایند اعلام آماده بودن سفارش را امتحان کنید. ارسال اعلان دستگاه و ایمیل شبیه‌سازی می‌شود.")}</p>
        <button className="btn" type="button" disabled={!enabled.length} onClick={() => {
          setDelivery(enabled.map(option => option.id));
          if (channels.inApp) notify("Your pickup order is ready.", "سفارش بیرون‌بر شما آماده است.");
        }}>{copy("Preview order-ready notification", "پیش‌نمایش اعلان سفارش آماده")}</button>
        {delivery.length > 0 && <ul className={styles.list} aria-live="polite">{options.filter(option => delivery.includes(option.id)).map(option =>
          <li key={option.id}><strong>{copy(option.en, option.fa)}</strong> · {copy("Your pickup order is ready.", "سفارش بیرون‌بر شما آماده است.")}</li>)}</ul>}
      </article>
    </div>
  </section>;
}

export function Extras({ copy, notify }: { copy: Copy; notify: Notify }) {
  const [points, setPoints] = useState(80);
  const [earned, setEarned] = useState(false);
  const [total, setTotal] = useState("960000");
  const [guests, setGuests] = useState(3);
  const amount = Number(total);
  const valid = total !== "" && Number.isSafeInteger(amount) && amount >= 0 && amount <= 1000000000;
  const base = Math.floor(amount / guests);
  const remainder = amount % guests;
  const money = (value: number) => new Intl.NumberFormat(copy("en", "fa")).format(value);

  return <section id="extras" className={styles.section} aria-labelledby="extra-title">
    <div className="sectionhead"><h2 id="extra-title">{copy("Rewards & extras", "پاداش و امکانات بیشتر")}</h2></div>
    <div className={styles.columns}>
      <article className="panel">
        <h3>{copy("Loyalty rewards", "پاداش وفاداری")}</h3>
        <p role="status"><strong>{money(points)}</strong> {copy("points · 100 points unlock a filter coffee.", "امتیاز · با ۱۰۰ امتیاز یک قهوه دمی بگیرید.")}</p>
        <progress className={styles.progress} max={100} value={Math.min(points, 100)} aria-label={copy("Progress toward reward", "پیشرفت تا پاداش")}/>
        <div className="order-actions">
          <button className="btn secondary" type="button" disabled={earned} onClick={() => { setPoints(points + 20); setEarned(true); }}>{copy("Simulate earning 20 points", "دریافت آزمایشی ۲۰ امتیاز")}</button>
          <button className="btn" type="button" disabled={points < 100} onClick={() => {
            setPoints(points - 100);
            notify("Filter coffee reward redeemed in preview.", "پاداش قهوه دمی در پیش‌نمایش دریافت شد.");
          }}>{copy("Redeem reward", "دریافت پاداش")}</button>
        </div>
      </article>
      <article className="panel">
        <h3>{copy("Split a bill", "تقسیم صورتحساب")}</h3>
        <div className={styles.fields}>
          <label className="field">{copy("Total in IRR", "مبلغ کل به ریال")}<input type="number" min={0} max={1000000000} step={1} value={total} onChange={event => setTotal(event.target.value)}/></label>
          <label className="field">{copy("People", "تعداد نفرات")}<select value={guests} onChange={event => setGuests(Number(event.target.value))}>
            {[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(value => <option key={value}>{value}</option>)}
          </select></label>
        </div>
        <p className="notice" role="status">{valid ? <>
          {money(guests - remainder)} × {money(base)} IRR
          {remainder > 0 && <> + {money(remainder)} × {money(base + 1)} IRR</>}
        </> : copy("Enter a whole amount from 0 to 1,000,000,000 IRR.", "مبلغ صحیحی بین صفر و یک میلیارد ریال وارد کنید.")}</p>
        <a href="#discovery" className="btn secondary">{copy("Edit discovery preferences", "ویرایش ترجیح‌های کشف کافه")}</a>
      </article>
    </div>
  </section>;
}
