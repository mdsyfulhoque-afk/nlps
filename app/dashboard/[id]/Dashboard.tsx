"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Handover, Order, Shop } from "@/lib/types";

const fmt = (n: number) => "৳" + n.toLocaleString("en-US");
const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { timeZone: "Asia/Dhaka", dateStyle: "medium", timeStyle: "short" });

export default function Dashboard({ shopId }: { shopId: string }) {
  const [shop, setShop] = useState<Shop | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [handovers, setHandovers] = useState<Handover[]>([]);
  const [storage, setStorage] = useState("");
  const [error, setError] = useState("");
  const [key, setKey] = useState("");

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const k = q.get("key") || localStorage.getItem(`bb_owner_${shopId}`) || "";
    setKey(k);
    const load = async () => {
      const res = await fetch(`/api/shops/${encodeURIComponent(shopId)}/orders?key=${encodeURIComponent(k)}`, { cache: "no-store" });
      const localOrders: Order[] = JSON.parse(localStorage.getItem(`bb_orders_${shopId}`) || "[]");
      const localHandovers: Handover[] = JSON.parse(localStorage.getItem(`bb_handovers_${shopId}`) || "[]");
      if (res.ok) {
        const d = await res.json();
        setShop(d.shop);
        setStorage(d.storage);
        const seen = new Set<string>();
        setOrders([...d.orders, ...localOrders].filter((o: Order) => (seen.has(o.id) ? false : (seen.add(o.id), true))));
        setHandovers([...d.handovers, ...localHandovers]);
        setError("");
      } else if (localOrders.length || localHandovers.length) {
        setOrders(localOrders);
        setHandovers(localHandovers);
        const s = localStorage.getItem(`bb_shop_${shopId}`);
        if (s) setShop(JSON.parse(s));
        setStorage("browser");
      } else {
        setError(res.status === 403 ? "Dashboard link-এ key ভুল বা নেই। (Wrong or missing owner key.)" : "দোকান পাওয়া যায়নি। (Shop not found.)");
      }
    };
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [shopId]);

  const total = orders.reduce((s, o) => s + o.total, 0);

  return (
    <main className="wrap">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h1>{shop?.name ?? "Dashboard"}</h1>
        <div className="row">
          <Link className="btn small ghost" href={`/try/${shopId}`} target="_blank">Test chat</Link>
          {key && !shopId.startsWith("demo-") && (
            <Link className="btn small ghost" href={`/onboard?id=${shopId}&key=${key}`}>তথ্য বদলান (edit)</Link>
          )}
        </div>
      </div>
      {error && <div className="error">{error}</div>}
      {storage === "memory" && (
        <div className="error">Server-এ permanent storage নেই: অর্ডার কিছুক্ষণ পর মুছে যেতে পারে। Upstash Redis যুক্ত করুন। (No permanent storage yet.)</div>
      )}
      <div className="grid3">
        <div className="card"><div className="hint">Test অর্ডার</div><h2>{orders.length}</h2></div>
        <div className="card"><div className="hint">মোট (test)</div><h2>{fmt(total)}</h2></div>
        <div className="card"><div className="hint">মানুষের কাছে পাঠানো</div><h2>{handovers.length}</h2></div>
      </div>

      <div className="card">
        <h2>অর্ডার <span className="hint">Orders · প্রতি ১৫ সেকেন্ডে নিজে থেকে update হয়</span></h2>
        {orders.length === 0 ? (
          <p className="hint">এখনো কোনো অর্ডার নেই। Test chat থেকে একটা অর্ডার দিয়ে দেখুন।</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table>
              <thead>
                <tr><th>কখন</th><th>Item</th><th>তারিখ</th><th>Customer</th><th>Delivery</th><th>মোট</th><th>অগ্রিম</th></tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td>{when(o.createdAt)}<div className="hint">{o.id}</div></td>
                    <td>{o.productName}, {o.variantLabel} × {o.qty}{o.note && <div className="hint">“{o.note}”</div>}</td>
                    <td>{o.date}</td>
                    <td>{o.name}<div className="hint">{o.phone}</div></td>
                    <td>{o.fulfil === "pickup" ? "Pickup" : `${o.area} (${fmt(o.deliveryCharge)})`}<div className="hint">{o.fulfil === "delivery" ? o.address : ""}</div></td>
                    <td><b>{fmt(o.total)}</b></td>
                    <td>{fmt(o.advance)}<div><span className="badge">test, unpaid</span></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <h2>আপনার কাছে পাঠানো চ্যাট <span className="hint">Handovers</span></h2>
        {handovers.length === 0 ? (
          <p className="hint">কোনোটা নেই।</p>
        ) : (
          <table>
            <thead><tr><th>কখন</th><th>কারণ</th><th>Customer-এর শেষ বার্তা</th></tr></thead>
            <tbody>
              {handovers.map((h) => (
                <tr key={h.id}><td>{when(h.createdAt)}</td><td>{h.reason}</td><td>{h.lastMessage}</td></tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="hint">Live চালু হলে এগুলো সাথে সাথে আপনার WhatsApp-এ alert হিসেবে যাবে। এখন test mode, তাই শুধু এখানে দেখায়।</p>
      </div>
    </main>
  );
}
