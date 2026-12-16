import Script from "next/script";
import Link from "next/link";
import { getShop } from "@/lib/store";

// A pretend shop website with the chat widget on it, so the owner sees exactly what customers will see.

export default async function TryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const shop = await getShop(id).catch(() => null);
  const first = shop?.products.find((p) => p.available);
  const lastZone = shop?.zones[shop.zones.length - 1]?.area.split(",")[0].trim();
  const examples = [
    first ? `${first.aliases.split(",")[0].trim() || first.name} er dam koto?` : "dam koto?",
    first ? `${first.name} অর্ডার করবো` : "অর্ডার করবো",
    lastZone ? `${lastZone} te delivery charge koto?` : "delivery charge koto?",
    shop?.faqs[0] ? shop.faqs[0].q.split("?")[0] + "?" : "advance koto dite hobe?",
    "manusher sathe kotha bolbo",
  ];
  return (
    <>
      <div className="topbar">
        <Link className="logo" href="/">
          বিক্রি বন্ধু <small>demo website</small>
        </Link>
        <span className="badge">TEST MODE</span>
      </div>
      <main className="wrap">
        <p className="hint">
          এটা একটা নমুনা website। ডান দিকের নিচে <b>💬 চ্যাট করুন</b> বাটনে চাপ দিয়ে customer-এর মতো চ্যাট করে দেখুন।
          (This is a sample shop website. Click the chat bubble at the bottom right.)
        </p>
        <div className="shop-hero">
          <h1>{shop?.name ?? "আপনার দোকান"}</h1>
          <p>{shop?.about}</p>
          {shop && <p className="hint">{shop.address} · {shop.hours}</p>}
        </div>
        {shop && (
          <div className="items">
            {shop.products.filter((p) => p.available).map((p) => (
              <div className="item" key={p.id}>
                <b>{p.name}</b>
                <small>{p.variants.map((v) => `${v.label}: ৳${v.price.toLocaleString("en-US")}`).join(" · ")}</small>
                {p.note && <p className="hint">{p.note}</p>}
              </div>
            ))}
          </div>
        )}
        <div className="card" style={{ marginTop: 24 }}>
          <b>চেষ্টা করে দেখুন (try these):</b>
          <ul>
            {examples.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
          <Link href={`/dashboard/${id}`}>Dashboard-এ অর্ডার দেখুন →</Link>
        </div>
      </main>
      <Script src="/widget.js" data-shop={id} strategy="afterInteractive" />
    </>
  );
}
