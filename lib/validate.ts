import type { DeliveryZone, FAQ, Product, Shop, ShopType } from "./types";

// Cleans what the onboarding form sends, so bad or huge input cannot break the agent.

const str = (v: unknown, max: number): string => (typeof v === "string" ? v.trim().slice(0, max) : "");
const numb = (v: unknown, min: number, max: number): number => {
  const n = Number(typeof v === "string" ? v.replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d))) : v);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, Math.round(n)));
};

export interface ValidationResult {
  shop?: Omit<Shop, "id" | "createdAt">;
  errors: string[];
}

export function cleanShop(input: unknown): ValidationResult {
  const errors: string[] = [];
  const o = (input ?? {}) as Record<string, unknown>;
  const type: ShopType = o.type === "homefood" ? "homefood" : "cake";
  const name = str(o.name, 80);
  if (!name) errors.push("দোকানের নাম দিন (Shop name is required).");
  const whatsapp = str(o.whatsapp, 20).replace(/[^\d+]/g, "");
  if (!/^(?:\+?88)?01[3-9]\d{8}$/.test(whatsapp)) errors.push("সঠিক WhatsApp নম্বর দিন, যেমন 01712345678 (Valid WhatsApp number needed).");

  const rawProducts = Array.isArray(o.products) ? o.products.slice(0, 60) : [];
  const products: Product[] = rawProducts
    .map((p: unknown, i: number) => {
      const r = (p ?? {}) as Record<string, unknown>;
      const variants = (Array.isArray(r.variants) ? r.variants.slice(0, 8) : [])
        .map((v: unknown) => {
          const vv = (v ?? {}) as Record<string, unknown>;
          return { label: str(vv.label, 40), price: numb(vv.price, 0, 1_000_000) };
        })
        .filter((v) => v.label && v.price > 0);
      return {
        id: str(r.id, 40) || `p${i + 1}`,
        name: str(r.name, 80),
        aliases: str(r.aliases, 300),
        category: str(r.category, 40),
        variants,
        leadHours: numb(r.leadHours, 0, 24 * 30),
        flavours: str(r.flavours, 200),
        note: str(r.note, 300),
        available: r.available !== false,
      };
    })
    .filter((p) => p.name && p.variants.length > 0);
  if (products.length === 0) errors.push("অন্তত একটা product দিন, নাম আর দামসহ (Add at least one product with a price).");
  const ids = new Set<string>();
  products.forEach((p, i) => {
    if (ids.has(p.id)) p.id = `${p.id}-${i}`;
    ids.add(p.id);
  });

  const zones: DeliveryZone[] = (Array.isArray(o.zones) ? o.zones.slice(0, 30) : [])
    .map((z: unknown) => {
      const r = (z ?? {}) as Record<string, unknown>;
      return { area: str(r.area, 200), charge: numb(r.charge, 0, 100_000) };
    })
    .filter((z) => z.area);
  const pickup = o.pickup === true;
  if (zones.length === 0 && !pickup) errors.push("অন্তত একটা delivery এলাকা দিন, অথবা pickup চালু করুন (Add a delivery area or enable pickup).");

  const faqs: FAQ[] = (Array.isArray(o.faqs) ? o.faqs.slice(0, 40) : [])
    .map((f: unknown) => {
      const r = (f ?? {}) as Record<string, unknown>;
      return { q: str(r.q, 200), a: str(r.a, 600) };
    })
    .filter((f) => f.q && f.a);

  const paymentMethods = (Array.isArray(o.paymentMethods) ? o.paymentMethods : [])
    .map((m: unknown) => str(m, 30))
    .filter(Boolean)
    .slice(0, 6);

  if (errors.length) return { errors };
  return {
    errors,
    shop: {
      type,
      name,
      ownerName: str(o.ownerName, 60) || "মালিক",
      whatsapp: whatsapp.replace(/^\+?88/, ""),
      address: str(o.address, 200),
      hours: str(o.hours, 120),
      about: str(o.about, 400),
      products,
      zones,
      pickup,
      pickupAddress: str(o.pickupAddress, 200) || str(o.address, 200),
      advancePercent: numb(o.advancePercent, 0, 100),
      paymentMethods: paymentMethods.length ? paymentMethods : ["Cash on delivery"],
      cancellationPolicy: str(o.cancellationPolicy, 600),
      customPolicy: str(o.customPolicy, 600),
      faqs,
      handoverAbove: numb(o.handoverAbove, 0, 10_000_000) || 5000,
    },
  };
}
