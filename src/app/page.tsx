import Link from "next/link";
import { Coffee, MapPin, Search } from "lucide-react";
import { amenities, discoverCafes } from "@/lib/catalog";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Home({ searchParams }: Props) {
  const values = await searchParams;
  const filters = Object.fromEntries(Object.entries(values).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
  const cafes = await discoverCafes(filters);
  return (
    <main className="wrap discover">
      <section className="discover-head">
        <h1>Discover cafés</h1>
        <p>Find a spot for your next coffee, catch-up, or quiet hour.</p>
        <form className="discover-form">
          <div className="searchbox">
            <Search size={20} aria-hidden="true" />
            <input name="q" defaultValue={filters.q} aria-label="Search cafés" placeholder="Search cafés" />
            <input name="city" defaultValue={filters.city} aria-label="City" placeholder="City" />
            <button className="btn">Search</button>
          </div>
          <div className="filters">
            {amenities.map(([key, label]) => (
              <label key={key} className="chip">
                <input type="checkbox" name={key} value="YES" defaultChecked={filters[key] === "YES" || (key === "outdoorSeating" && filters.outdoor === "YES")} />
                {label}
              </label>
            ))}
            <button className="chip">Apply filters</button>
          </div>
        </form>
      </section>
      <h2 className="result-count">{cafes.length} {cafes.length === 1 ? "café found" : "cafés found"}</h2>
      {cafes.length ? (
        <div className="grid">
          {cafes.map((cafe, index) => (
            <Link className="card" href={`/cafes/${cafe.slug}`} key={cafe.id}>
              <div className={`cafe-art ${index % 2 ? "alt" : ""}`} aria-hidden="true"><Coffee size={56} strokeWidth={1} /></div>
              <div className="cardbody">
                <h3>{cafe.name}</h3>
                <div className="address"><MapPin size={14} aria-hidden="true" />{cafe.address} · {cafe.city}</div>
                <div className="attributes">
                  {amenities.map(([field, label]) => <span className={`tag ${cafe[field] === "UNKNOWN" ? "unknown" : ""}`} key={field}>{cafe[field] === "YES" ? label : cafe[field] === "NO" ? `No ${label.toLowerCase()}` : `${label} unknown`}</span>)}
                </div>
              </div>
            </Link>
          ))}
        </div>
      ) : <div className="empty">No cafés match these filters. <Link href="/">Clear filters</Link></div>}
    </main>
  );
}
