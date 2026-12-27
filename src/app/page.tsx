import Link from "next/link";
import { Coffee, MapPin, Search } from "lucide-react";
import { amenities, discoverCafes } from "@/lib/catalog";
import { getServerLocale } from "@/lib/i18n/server";
import { formatMessage, t, type MessageKey } from "@/lib/i18n";

const amenityMessages: Record<string, MessageKey> = {
  quiet: "amenity.quiet", wifi: "amenity.wifi", outdoorSeating: "amenity.outdoor", accessible: "amenity.accessible",
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Home({ searchParams }: Props) {
  const locale = await getServerLocale();
  const values = await searchParams;
  const filters = Object.fromEntries(Object.entries(values).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
  const cafes = await discoverCafes(filters);
  return (
    <main className="wrap discover">
      <section className="discover-head">
        <h1>{t("home.title", locale)}</h1>
        <p>{t("home.subtitle", locale)}</p>
        <form className="discover-form">
          <div className="searchbox">
            <Search size={20} aria-hidden="true" />
            <input name="q" defaultValue={filters.q} aria-label={t("home.searchLabel", locale)} placeholder={t("home.searchLabel", locale)} />
            <input name="city" defaultValue={filters.city} aria-label={t("home.city", locale)} placeholder={t("home.city", locale)} />
            <button className="btn">{t("home.search", locale)}</button>
          </div>
          <div className="filters">
            {amenities.map(([key, label]) => (
              <label key={key} className="chip">
                <input type="checkbox" name={key} value="YES" defaultChecked={filters[key] === "YES" || (key === "outdoorSeating" && filters.outdoor === "YES")} />
                {t(amenityMessages[key], locale)}
              </label>
            ))}
            <button className="chip">{t("home.applyFilters", locale)}</button>
          </div>
        </form>
      </section>
      <h2 className="result-count">{cafes.length} {t(cafes.length === 1 ? "home.oneCafe" : "home.manyCafes", locale)}</h2>
      {cafes.length ? (
        <div className="grid">
          {cafes.map((cafe, index) => (
            <Link className="card" href={`/cafes/${cafe.slug}`} key={cafe.id}>
              <div className={`cafe-art ${index % 2 ? "alt" : ""}`} aria-hidden="true"><Coffee size={56} strokeWidth={1} /></div>
              <div className="cardbody">
                <h3>{cafe.name}</h3>
                <div className="address"><MapPin size={14} aria-hidden="true" />{cafe.address} · {cafe.city}</div>
                <div className="attributes">
                  {amenities.map(([field]) => { const label = t(amenityMessages[field], locale); return <span className={`tag ${cafe[field] === "UNKNOWN" ? "unknown" : ""}`} key={field}>{cafe[field] === "YES" ? label : cafe[field] === "NO" ? formatMessage("home.noAttribute", locale, { attribute: label }) : formatMessage("home.attributeUnknown", locale, { attribute: label })}</span>; })}
                </div>
              </div>
            </Link>
          ))}
        </div>
      ) : <div className="empty">{t("home.noMatches", locale)} <Link href="/">{t("home.clearFilters", locale)}</Link></div>}
    </main>
  );
}
