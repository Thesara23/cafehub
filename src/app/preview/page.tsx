"use client";

import { Bell, Compass, Gift, Users } from "lucide-react";
import { useState } from "react";
import { useLanguage } from "../language-provider";
import Discovery from "./discovery";
import Social from "./social";
import { Extras, Notifications, type DemoNotice } from "./extras";
import styles from "./preview.module.css";

export default function PreviewPage() {
  const { locale, t } = useLanguage();
  const copy = (en: string, fa: string) => locale === "fa" ? fa : en;
  const [notices, setNotices] = useState<DemoNotice[]>([
    { id: "welcome", en: "Roshan House posted a new tasting event.", fa: "روشان هاوس رویداد تازه‌ای برای چشیدن قهوه منتشر کرد.", read: false },
  ]);
  function notify(en: string, fa: string) {
    setNotices(current => [{ id: crypto.randomUUID(), en, fa, read: false }, ...current]);
  }
  const unread = notices.filter(notice => !notice.read).length;

  return <main className={`wrap ${styles.preview}`}>
    <header className={styles.hero}>
      <div className="eyebrow">{copy("CaféHub preview", "پیش‌نمایش کافه‌هاب")}</div>
      <h1>{t("nav.preview")}</h1>
      <p>{copy("Find a new favorite, make plans, and catch up with café friends.", "کافه محبوب تازه‌ای پیدا کنید، برنامه بریزید و از دوستان کافه‌گردتان خبر بگیرید.")}</p>
      <p className="small">{copy("Interactive demo with sample data. Changes reset on reload.", "دموی تعاملی با داده‌های نمونه. تغییرات با بارگذاری دوباره پاک می‌شوند.")}</p>
    </header>
    <nav className={styles.sections} aria-label={copy("Preview sections", "بخش‌های پیش‌نمایش")}>
      <a className="chip" href="#discovery"><Compass size={17} aria-hidden="true"/>{copy("Discovery", "کشف کافه‌ها")}</a>
      <a className="chip" href="#social"><Users size={17} aria-hidden="true"/>{copy("Community", "جامعه")}</a>
      <a className="chip" href="#notifications"><Bell size={17} aria-hidden="true"/>{copy("Notifications", "اعلان‌ها")} ({unread})</a>
      <a className="chip" href="#extras"><Gift size={17} aria-hidden="true"/>{copy("Rewards & extras", "پاداش و امکانات بیشتر")}</a>
    </nav>
    <Discovery copy={copy} notify={notify}/>
    <Social copy={copy} notify={notify}/>
    <Notifications copy={copy} notices={notices} notify={notify}
      markRead={() => setNotices(current => current.map(notice => ({ ...notice, read: true })))}/>
    <Extras copy={copy} notify={notify}/>
  </main>;
}
