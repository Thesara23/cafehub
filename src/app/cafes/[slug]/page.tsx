import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Coffee, MapPin } from "lucide-react";
import { amenities, getPublicMenu } from "@/lib/catalog";
import CafeMenu from "./menu";
import { getServerLocale } from "@/lib/i18n/server";
import { formatMessage, t, type MessageKey } from "@/lib/i18n";

const amenityMessages: Record<string, MessageKey> = {
  quiet: "amenity.quiet", wifi: "amenity.wifi", outdoorSeating: "amenity.outdoor", accessible: "amenity.accessible",
};

export default async function CafePage({ params }: { params: Promise<{ slug: string }> }) {
  const locale = await getServerLocale();
  const cafe = await getPublicMenu((await params).slug);
  if (!cafe) return notFound();
  return (
    <main className="wrap">
      <Link href="/" className="back-link"><ArrowLeft size={17} /> {t("nav.discover", locale)}</Link>
      <div className="cafe-art cafe-cover" aria-hidden="true"><Coffee size={76} strokeWidth={1} /></div>
      <section className="detailhero">
        <h1>{cafe.name}</h1>
        <p>{cafe.description}</p>
        <p className="address"><MapPin size={15} />{cafe.address} · {cafe.city}
          {cafe.latitude != null && cafe.longitude != null && <a target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${cafe.latitude},${cafe.longitude}`}>{t("cafe.directions", locale)}</a>}
        </p>
        <div className="attributes">
          {amenities.map(([field]) => { const label = t(amenityMessages[field], locale); return <span key={field} className={`tag ${cafe[field] === "UNKNOWN" ? "unknown" : ""}`}>{cafe[field] === "YES" ? label : cafe[field] === "NO" ? formatMessage("home.noAttribute", locale, { attribute: label }) : formatMessage("home.attributeUnknown", locale, { attribute: label })}</span>; })}
        </div>
      </section>
      <CafeMenu cafeId={cafe.id} categories={cafe.categories} />
    </main>
  );
}
