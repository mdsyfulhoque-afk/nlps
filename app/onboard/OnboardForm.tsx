"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { DEMO_CAKE, DEMO_FOOD } from "@/lib/demoShops";
import type { DeliveryZone, FAQ, Product, Shop, ShopType } from "@/lib/types";

type Form = Omit<Shop, "id" | "createdAt"> & { nameEn: string };

const PAYMENT_OPTIONS = ["bKash", "Nagad", "Rocket", "Cash on delivery", "Card"];

function blankProduct(type: ShopType, n: number): Product {
  return {
    id: `p${n}-${Math.random().toString(36).slice(2, 6)}`,
    name: "",
    aliases: "",
    category: "",
    variants: type === "cake" ? [{ label: "1 pound", price: 0 }, { label: "2 pound", price: 0 }] : [{ label: "1 plate", price: 0 }],
    leadHours: type === "cake" ? 24 : 12,
    flavours: "",
    note: "",
    available: true,
  };
}

function blank(type: ShopType): Form {
  return {
    type,
    name: "",
    nameEn: "",
    ownerName: "",
    whatsapp: "",
    address: "",
    hours: "",
    about: "",
    products: [blankProduct(type, 1)],
    zones: [{ area: "", charge: 60 }],
    pickup: true,
    pickupAddress: "",
    advancePercent: type === "cake" ? 50 : 30,
    paymentMethods: ["bKash", "Nagad", "Cash on delivery"],
    cancellationPolicy: "",
    customPolicy: "",
    faqs: [],
    handoverAbove: 5000,
  };
}

function fromShop(s: Shop, nameEn = ""): Form {
  const copy = JSON.parse(JSON.stringify(s)) as Shop;
  const { id: _id, createdAt: _c, ...rest } = copy;
  void _id;
  void _c;
  return { ...rest, nameEn };
}

interface Saved {
  id: string;
  ownerKey: string;
  storage: "redis" | "file" | "memory";
}

export default function OnboardForm() {
  const [f, setF] = useState<Form>(blank("cake"));
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [edit, setEdit] = useState<{ id: string; key: string } | null>(null);
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
    const q = new URLSearchParams(window.location.search);
    const id = q.get("id");
    const key = q.get("key");
    if (id && key) {
      setEdit({ id, key });
      fetch(`/api/shops/${encodeURIComponent(id)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.shop) setF(fromShop(d.shop));
          else {
            const local = localStorage.getItem(`bb_shop_${id}`);
            if (local) setF(fromShop(JSON.parse(local)));
          }
        });
    }
  }, []);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
  const setProduct = (i: number, patch: Partial<Product>) =>
    setF((x) => ({ ...x, products: x.products.map((p, j) => (j === i ? { ...p, ...patch } : p)) }));
  const setZone = (i: number, patch: Partial<DeliveryZone>) =>
    setF((x) => ({ ...x, zones: x.zones.map((z, j) => (j === i ? { ...z, ...patch } : z)) }));
  const setFaq = (i: number, patch: Partial<FAQ>) => setF((x) => ({ ...x, faqs: x.faqs.map((z, j) => (j === i ? { ...z, ...patch } : z)) }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErrors([]);
    try {
      const url = edit ? `/api/shops/${encodeURIComponent(edit.id)}?key=${encodeURIComponent(edit.key)}` : "/api/shops";
      const res = await fetch(url, {
        method: edit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(f),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrors(data.errors || ["Save failed"]);
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      const ownerKey = edit ? edit.key : data.ownerKey;
      localStorage.setItem(`bb_shop_${data.id}`, JSON.stringify(data.shop));
      localStorage.setItem(`bb_owner_${data.id}`, ownerKey);
      setSaved({ id: data.id, ownerKey, storage: data.storage });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setErrors(["Connection problem. আবার চেষ্টা করুন।"]);
    } finally {
      setSaving(false);
    }
  }

  if (saved) {
    const embed = `<script src="${origin}/widget.js" data-shop="${saved.id}" async></script>`;
    const dash = `/dashboard/${saved.id}?key=${saved.ownerKey}`;
    return (
      <div className="success">
        <h2>✅ Agent তৈরি! (Your agent is ready)</h2>
        <p>
          দোকানের ID: <code>{saved.id}</code>
        </p>
        <div className="row">
          <Link className="btn" href={`/try/${saved.id}`} target="_blank">Website-এ দেখুন</Link>
          <Link className="btn ghost" href={`/chat/${saved.id}`} target="_blank">শুধু chat খুলুন</Link>
          <Link className="btn ghost" href={dash} target="_blank">Dashboard</Link>
        </div>
        <h3 style={{ marginTop: 18 }}>আপনার website-এ বসানোর code</h3>
        <p className="hint">এই এক লাইন website-এর {"</body>"}-এর ঠিক আগে বসান। (Paste before {"</body>"} on your site.)</p>
        <pre>{embed}</pre>
        <h3>Dashboard link (গোপন রাখুন)</h3>
        <p className="hint">এই link দিয়েই অর্ডার দেখবেন আর তথ্য বদলাবেন। কাউকে দেবেন না। (Keep this link private.)</p>
        <pre>{origin + dash}</pre>
        <p className="hint">
          তথ্য বদলাতে: <Link href={`/onboard?id=${saved.id}&key=${saved.ownerKey}`}>এখানে চাপুন (edit)</Link>
        </p>
        {saved.storage === "memory" && (
          <div className="error" style={{ marginTop: 12 }}>
            সতর্কতা: server-এ এখনো permanent storage চালু হয়নি, তাই এই দোকান কিছুক্ষণ পর server থেকে মুছে যেতে পারে। এই browser-এ একটা কপি রাখা আছে,
            তাই এখান থেকে test করা যাবে, কিন্তু অন্য website-এ বসানোর আগে Upstash Redis যুক্ত করুন (deploy guide-এর ধাপ ২)।
            <br />
            (Warning: no permanent storage yet. Connect Upstash Redis before putting this on a real website.)
          </div>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={submit}>
      {errors.length > 0 && (
        <div className="error">
          {errors.map((e) => (
            <div key={e}>{e}</div>
          ))}
        </div>
      )}

      {!edit && (
        <div className="card">
          <b>দ্রুত শুরু (Quick start):</b>
          <div className="row" style={{ marginTop: 8 }}>
            <button type="button" className="btn small ghost" onClick={() => setF(fromShop(DEMO_CAKE, "Mishti Muhurto Bakery"))}>
              নমুনা cake shop দিয়ে ভরুন
            </button>
            <button type="button" className="btn small ghost" onClick={() => setF(fromShop(DEMO_FOOD, "Ammur Rannaghor"))}>
              নমুনা home food দিয়ে ভরুন
            </button>
            <button type="button" className="btn small ghost" onClick={() => setF(blank(f.type))}>
              খালি form
            </button>
          </div>
          <p className="hint">নমুনা দিয়ে ভরে নিজের দাম আর নাম বসিয়ে নিন। (Fill with a sample, then change it to your own.)</p>
        </div>
      )}

      <div className="card">
        <h2>১. দোকানের তথ্য <span className="hint">Shop details</span></h2>
        <div className="grid2">
          <div>
            <label>ব্যবসার ধরন <span className="en">Business type</span></label>
            <select value={f.type} onChange={(e) => set("type", e.target.value as ShopType)}>
              <option value="cake">Cake / bakery</option>
              <option value="homefood">Home food / রান্না</option>
            </select>
          </div>
          <div>
            <label>দোকানের নাম <span className="en">Shop name</span></label>
            <input value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="মিষ্টি মুহূর্ত বেকারি" required />
          </div>
          <div>
            <label>নাম ইংরেজিতে <span className="en">Name in English (for the link)</span></label>
            <input value={f.nameEn} onChange={(e) => set("nameEn", e.target.value)} placeholder="Mishti Muhurto Bakery" />
          </div>
          <div>
            <label>মালিকের নাম <span className="en">Owner name, as customers call you</span></label>
            <input value={f.ownerName} onChange={(e) => set("ownerName", e.target.value)} placeholder="নাসরিন আপা" />
          </div>
          <div>
            <label>মালিকের WhatsApp নম্বর <span className="en">Owner WhatsApp</span></label>
            <input value={f.whatsapp} onChange={(e) => set("whatsapp", e.target.value)} placeholder="01712345678" inputMode="tel" required />
            <div className="hint">Customer মানুষ চাইলে এই নম্বরের WhatsApp link দেওয়া হবে।</div>
          </div>
          <div>
            <label>খোলার সময় <span className="en">Opening hours</span></label>
            <input value={f.hours} onChange={(e) => set("hours", e.target.value)} placeholder="প্রতিদিন সকাল ১০টা থেকে রাত ১০টা" />
          </div>
        </div>
        <div style={{ marginTop: 10 }}>
          <label>ঠিকানা <span className="en">Address</span></label>
          <input value={f.address} onChange={(e) => set("address", e.target.value)} placeholder="মিরপুর ১০, ঢাকা" />
        </div>
        <div style={{ marginTop: 10 }}>
          <label>দোকান সম্পর্কে এক লাইন <span className="en">About (one line)</span></label>
          <input value={f.about} onChange={(e) => set("about", e.target.value)} placeholder="ঘরে বানানো fresh cake, অর্ডার অনুযায়ী তৈরি।" />
        </div>
      </div>

      <div className="card">
        <h2>২. Product আর দাম <span className="hint">Products and prices</span></h2>
        <p className="hint">প্রতিটা item-এর size আর দাম দিন। Agent শুধু এই দামই বলবে। (The agent only quotes these prices.)</p>
        {f.products.map((p, i) => (
          <div className="product" key={p.id}>
            <div className="grid2">
              <div>
                <label>Item-এর নাম <span className="en">Name</span></label>
                <input value={p.name} onChange={(e) => setProduct(i, { name: e.target.value })} placeholder="চকলেট কেক" />
              </div>
              <div>
                <label>অন্য বানানে <span className="en">Other spellings, comma separated</span></label>
                <input value={p.aliases} onChange={(e) => setProduct(i, { aliases: e.target.value })} placeholder="chocolate cake, choco, chokolet" />
                <div className="hint">Customer যেভাবে লেখে: Banglish, English, ভুল বানান।</div>
              </div>
            </div>
            <label style={{ marginTop: 10 }}>Size আর দাম (৳) <span className="en">Sizes and prices</span></label>
            {p.variants.map((v, k) => (
              <div className="variant" key={k}>
                <input
                  value={v.label}
                  onChange={(e) => setProduct(i, { variants: p.variants.map((x, j) => (j === k ? { ...x, label: e.target.value } : x)) })}
                  placeholder="1 pound / 1 plate / 6 pcs"
                />
                <input
                  type="number"
                  min={0}
                  value={v.price || ""}
                  onChange={(e) => setProduct(i, { variants: p.variants.map((x, j) => (j === k ? { ...x, price: Number(e.target.value) } : x)) })}
                  placeholder="৳"
                />
                <button type="button" className="btn small danger" onClick={() => setProduct(i, { variants: p.variants.filter((_, j) => j !== k) })} disabled={p.variants.length <= 1}>
                  ✕
                </button>
              </div>
            ))}
            <button type="button" className="btn small ghost" onClick={() => setProduct(i, { variants: [...p.variants, { label: "", price: 0 }] })}>
              + size যোগ
            </button>
            <div className="grid3" style={{ marginTop: 10 }}>
              <div>
                <label>কত ঘণ্টা আগে অর্ডার <span className="en">Hours ahead</span></label>
                <input type="number" min={0} value={p.leadHours} onChange={(e) => setProduct(i, { leadHours: Number(e.target.value) })} />
              </div>
              <div>
                <label>Flavour <span className="en">optional</span></label>
                <input value={p.flavours} onChange={(e) => setProduct(i, { flavours: e.target.value })} placeholder="Vanilla, Chocolate" />
              </div>
              <div>
                <label>এখন পাওয়া যায়? <span className="en">Available</span></label>
                <select value={p.available ? "1" : "0"} onChange={(e) => setProduct(i, { available: e.target.value === "1" })}>
                  <option value="1">হ্যাঁ (Yes)</option>
                  <option value="0">না (No)</option>
                </select>
              </div>
            </div>
            <div style={{ marginTop: 10 }}>
              <label>ছোট বর্ণনা <span className="en">Short note</span></label>
              <input value={p.note} onChange={(e) => setProduct(i, { note: e.target.value })} placeholder="আমাদের সবচেয়ে বেশি বিক্রি হওয়া কেক।" />
            </div>
            <div style={{ marginTop: 10, textAlign: "right" }}>
              <button type="button" className="btn small danger" onClick={() => set("products", f.products.filter((_, j) => j !== i))} disabled={f.products.length <= 1}>
                এই item মুছুন
              </button>
            </div>
          </div>
        ))}
        <button type="button" className="btn ghost" onClick={() => set("products", [...f.products, blankProduct(f.type, f.products.length + 1)])}>
          + নতুন item
        </button>
      </div>

      <div className="card">
        <h2>৩. Delivery আর payment <span className="hint">Delivery and payment</span></h2>
        <label>Delivery এলাকা আর charge <span className="en">Areas (comma separated names) and charge</span></label>
        {f.zones.map((z, i) => (
          <div className="variant" key={i}>
            <input value={z.area} onChange={(e) => setZone(i, { area: e.target.value })} placeholder="Mirpur 10, Mirpur 2, মিরপুর" />
            <input type="number" min={0} value={z.charge} onChange={(e) => setZone(i, { charge: Number(e.target.value) })} placeholder="৳" />
            <button type="button" className="btn small danger" onClick={() => set("zones", f.zones.filter((_, j) => j !== i))}>
              ✕
            </button>
          </div>
        ))}
        <button type="button" className="btn small ghost" onClick={() => set("zones", [...f.zones, { area: "", charge: 0 }])}>
          + এলাকা যোগ
        </button>
        <div className="grid2" style={{ marginTop: 14 }}>
          <div>
            <label>দোকান থেকে pickup? <span className="en">Pickup allowed</span></label>
            <select value={f.pickup ? "1" : "0"} onChange={(e) => set("pickup", e.target.value === "1")}>
              <option value="1">হ্যাঁ (Yes)</option>
              <option value="0">না (No)</option>
            </select>
          </div>
          <div>
            <label>Pickup ঠিকানা <span className="en">Pickup address</span></label>
            <input value={f.pickupAddress} onChange={(e) => set("pickupAddress", e.target.value)} placeholder="মিরপুর ১০, গোলচত্বরের পাশে" />
          </div>
          <div>
            <label>অগ্রিম কত % <span className="en">Advance %</span></label>
            <input type="number" min={0} max={100} value={f.advancePercent} onChange={(e) => set("advancePercent", Number(e.target.value))} />
          </div>
          <div>
            <label>এর বেশি টাকার অর্ডার হলে আপনাকে জানাবে <span className="en">Alert owner above (৳)</span></label>
            <input type="number" min={0} value={f.handoverAbove} onChange={(e) => set("handoverAbove", Number(e.target.value))} />
          </div>
        </div>
        <label style={{ marginTop: 12 }}>Payment পদ্ধতি <span className="en">Payment methods</span></label>
        <div className="row">
          {PAYMENT_OPTIONS.map((m) => (
            <label key={m} style={{ fontWeight: 400, display: "flex", gap: 6, alignItems: "center" }}>
              <input
                type="checkbox"
                style={{ width: "auto" }}
                checked={f.paymentMethods.includes(m)}
                onChange={(e) => set("paymentMethods", e.target.checked ? [...f.paymentMethods, m] : f.paymentMethods.filter((x) => x !== m))}
              />
              {m}
            </label>
          ))}
        </div>
        <p className="hint">Pilot test mode-এ: কোনো আসল bKash বা Nagad যুক্ত হয় না, customer-কে টাকা না পাঠাতে বলা হয়।</p>
      </div>

      <div className="card">
        <h2>৪. নিয়ম আর সাধারণ প্রশ্ন <span className="hint">Policies and FAQ</span></h2>
        <label>বাতিলের নিয়ম <span className="en">Cancellation policy</span></label>
        <textarea value={f.cancellationPolicy} onChange={(e) => set("cancellationPolicy", e.target.value)} placeholder="Delivery-র 24 ঘণ্টা আগে বাতিল করলে অগ্রিম ফেরত।" />
        <label style={{ marginTop: 10 }}>কাস্টম/বিশেষ অর্ডারের নিয়ম <span className="en">Custom order policy</span></label>
        <textarea value={f.customPolicy} onChange={(e) => set("customPolicy", e.target.value)} placeholder="কাস্টম design-এর ছবি পাঠানোর পর দাম নিশ্চিত করা হবে।" />
        <label style={{ marginTop: 10 }}>সাধারণ প্রশ্ন আর উত্তর <span className="en">FAQ: add the questions customers ask most</span></label>
        {f.faqs.map((q, i) => (
          <div className="product" key={i}>
            <input value={q.q} onChange={(e) => setFaq(i, { q: e.target.value })} placeholder="প্রশ্ন: Eggless কেক হবে? (keywords: eggless, ডিম ছাড়া)" />
            <textarea style={{ marginTop: 6 }} value={q.a} onChange={(e) => setFaq(i, { a: e.target.value })} placeholder="উত্তর: হ্যাঁ, প্রতি পাউন্ডে 100 টাকা বেশি।" />
            <div style={{ textAlign: "right" }}>
              <button type="button" className="btn small danger" onClick={() => set("faqs", f.faqs.filter((_, j) => j !== i))}>
                মুছুন
              </button>
            </div>
          </div>
        ))}
        <button type="button" className="btn small ghost" onClick={() => set("faqs", [...f.faqs, { q: "", a: "" }])}>
          + প্রশ্ন যোগ
        </button>
        <p className="hint">প্রশ্নের মধ্যে customer যেভাবে লেখে সেই শব্দগুলো রাখুন (যেমন: eggless, dim chara, ডিম ছাড়া), তাহলে agent সহজে চিনবে।</p>
      </div>

      <div className="row">
        <button className="btn" disabled={saving}>{saving ? "Save হচ্ছে…" : edit ? "পরিবর্তন save করুন" : "Agent তৈরি করুন · Create agent"}</button>
      </div>
    </form>
  );
}
