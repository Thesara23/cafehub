import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Coffee, MapPin } from "lucide-react";
import { amenities, getPublicMenu } from "@/lib/catalog";
import CafeMenu from "./menu";

export default async function CafePage({ params }: { params: Promise<{ slug: string }> }) {
  const cafe = await getPublicMenu((await params).slug);
  if (!cafe) return notFound();
  return (
    <main className="wrap">
      <Link href="/" className="back-link"><ArrowLeft size={17} /> Discover</Link>
      <div className="cafe-art cafe-cover" aria-hidden="true"><Coffee size={76} strokeWidth={1} /></div>
      <section className="detailhero">
        <h1>{cafe.name}</h1>
        <p>{cafe.description}</p>
        <p className="address"><MapPin size={15} />{cafe.address} · {cafe.city}
          {cafe.latitude != null && cafe.longitude != null && <a target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${cafe.latitude},${cafe.longitude}`}>Directions ↗</a>}
        </p>
        <div className="attributes">
          {amenities.map(([field, label]) => <span key={field} className={`tag ${cafe[field] === "UNKNOWN" ? "unknown" : ""}`}>{cafe[field] === "YES" ? label : cafe[field] === "NO" ? `No ${label.toLowerCase()}` : `${label} unknown`}</span>)}
        </div>
      </section>
      <CafeMenu cafeId={cafe.id} categories={cafe.categories} />
    </main>
  );
}
