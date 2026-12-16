import { test } from "node:test";
import assert from "node:assert/strict";
import { initialState, respond, allowedNumbers } from "../lib/engine/agent";
import { DEMO_CAKE, DEMO_FOOD } from "../lib/demoShops";
import { parseDate } from "../lib/engine/dates";
import { detectLang, normalize, numbersIn } from "../lib/engine/text";
import { cleanShop } from "../lib/validate";
import type { ChatState, Order, Shop } from "../lib/types";

// 16 Dec 2026, 7 PM in Dhaka
const NOW = new Date("2026-12-16T13:00:00Z");

function chat(shop: Shop, msgs: string[]) {
  let st: ChatState = initialState();
  const replies = [];
  for (const m of msgs) {
    const r = respond(shop, st, m, NOW);
    st = r.state;
    replies.push(r);
  }
  return replies;
}

test("Banglish price question quotes exact prices from the shop data", () => {
  const [r] = chat(DEMO_CAKE, ["chocolate cake er dam koto?"]);
  assert.equal(r.intent, "product-info");
  assert.match(r.reply, /৳650/);
  assert.match(r.reply, /৳1,250/);
  assert.equal(r.state.lang, "banglish");
});

test("Bangla question gets Bangla digits", () => {
  const [r] = chat(DEMO_CAKE, ["রেড ভেলভেট কেকের দাম কত?"]);
  assert.match(r.reply, /৳৮৫০/);
  assert.equal(r.state.lang, "bn");
});

test("full Banglish cake order with delivery, totals and advance", () => {
  const rs = chat(DEMO_CAKE, [
    "chocolate cake er dam koto?",
    "2 pound ta nibo",
    "porshu",
    "Happy Birthday Riya",
    "mirpur 10",
    "Riya 01712345678",
    "House 12, Road 3, Mirpur 10",
    "ha",
  ]);
  const last = rs[rs.length - 1];
  assert.equal(last.intent, "order-confirmed");
  const ev = last.events.find((e) => e.type === "order");
  assert.ok(ev && ev.type === "order");
  const o = (ev as { order: Order }).order;
  assert.equal(o.unitPrice, 1250);
  assert.equal(o.deliveryCharge, 60);
  assert.equal(o.total, 1310);
  assert.equal(o.advance, 655);
  assert.equal(o.date, "2026-12-18");
  assert.equal(o.phone, "01712345678");
  assert.equal(o.name, "Riya");
  assert.equal(o.note, "Happy Birthday Riya");
  assert.equal(last.state.stage, "idle");
});

test("lead time is enforced: photo cake cannot be tomorrow", () => {
  const rs = chat(DEMO_CAKE, ["ফটো কেক অর্ডার করবো", "৩ পাউন্ড", "আগামীকাল"]);
  const r = rs[2];
  assert.equal(r.state.stage, "date");
  assert.match(r.reply, /৪৮ ঘণ্টা/);
});

test("Bangla pickup order with Bangla-digit phone number", () => {
  const rs = chat(DEMO_CAKE, ["ফটো কেক অর্ডার করবো", "৩ পাউন্ড", "২০ ডিসেম্বর", "না", "pickup", "আমার নাম সুমি, ০১৮১২৩৪৫৬৭৮", "হ্যাঁ"]);
  const o = (rs[6].events[0] as { order: Order }).order;
  assert.equal(o.total, 2600);
  assert.equal(o.advance, 1300);
  assert.equal(o.fulfil, "pickup");
  assert.equal(o.phone, "01812345678");
  assert.equal(o.name, "সুমি");
  assert.equal(o.date, "2026-12-20");
});

test("home food order with quantity and side question in the middle", () => {
  const rs = chat(DEMO_FOOD, ["kacchi lagbe 2ta", "1 plate", "kal", "kom jhal", "delivery charge koto?", "gulshan", "Tanvir", "01912345678", "Road 11, Gulshan 1", "yes"]);
  const o = (rs[9].events[0] as { order: Order }).order;
  assert.equal(o.qty, 2);
  assert.equal(o.total, 380 * 2 + 150);
  assert.equal(o.advance, Math.round(910 * 0.3));
});

test("large order is confirmed and also handed to the owner", () => {
  const rs = chat(DEMO_CAKE, ["2ta custom cake order korbo", "4 pound", "25 dec", "na", "gulshan", "Mim 01711111111", "Road 5, Gulshan 2", "ha"]);
  const last = rs[rs.length - 1];
  assert.deepEqual(last.events.map((e) => e.type), ["order", "handover"]);
});

test("complaint and request for a person go to the owner", () => {
  const [a] = chat(DEMO_CAKE, ["cake ta kharap chilo, refund chai"]);
  assert.equal(a.intent, "handover");
  assert.match(a.reply, /wa\.me\/8801700000000/);
  const [b] = chat(DEMO_CAKE, ["মানুষের সাথে কথা বলবো"]);
  assert.equal(b.intent, "handover");
});

test("FAQ, delivery to a named area, payment", () => {
  const [f] = chat(DEMO_CAKE, ["eggless hobe?"]);
  assert.match(f.reply, /eggless/);
  const [d] = chat(DEMO_CAKE, ["Do you deliver to Banani?"]);
  assert.match(d.reply, /৳150/);
  const [p] = chat(DEMO_CAKE, ["bkash e advance dite hobe?"]);
  assert.match(p.reply, /50%/);
});

test("'কেকের দাম কত' shows the menu, not a FAQ", () => {
  const [r] = chat(DEMO_CAKE, ["কেকের দাম কত?"]);
  assert.equal(r.intent, "menu");
});

test("unknown questions are flagged for the AI layer", () => {
  const rs = chat(DEMO_CAKE, ["apnara ki wedding cake banan?"]);
  assert.equal((rs[0] as { unknown?: boolean }).unknown ?? false, rs[0].intent === "unknown");
});

test("cancel in the middle of an order", () => {
  const rs = chat(DEMO_CAKE, ["vanilla cake order korbo", "batil"]);
  assert.equal(rs[1].state.stage, "idle");
  assert.equal(rs[1].intent, "order-cancelled");
});

test("dates: aj, kal, porshu, 25/12, ২৫ ডিসেম্বর, weekday", () => {
  assert.equal(parseDate(normalize("aj"), NOW), "2026-12-16");
  assert.equal(parseDate(normalize("kal"), NOW), "2026-12-17");
  assert.equal(parseDate(normalize("porshu"), NOW), "2026-12-18");
  assert.equal(parseDate(normalize("25/12"), NOW), "2026-12-25");
  assert.equal(parseDate(normalize("২৫ ডিসেম্বর"), NOW), "2026-12-25");
  assert.equal(parseDate(normalize("5 jan"), NOW), "2027-01-05");
  assert.equal(parseDate(normalize("shukrobar"), NOW), "2026-12-18");
});

test("language detection", () => {
  assert.equal(detectLang("দাম কত?", "bn"), "bn");
  assert.equal(detectLang("dam koto bhai", "bn"), "banglish");
  assert.equal(detectLang("How much is the vanilla cake?", "bn"), "en");
  assert.equal(detectLang("pickup", "bn"), "bn");
});

test("number guard allows shop numbers only", () => {
  const allowed = allowedNumbers(DEMO_CAKE);
  assert.ok(allowed.has(650));
  assert.ok(allowed.has(100)); // eggless extra, from FAQ
  assert.ok(!allowed.has(999));
  assert.deepEqual(numbersIn("৳১,২৫০ আর 60"), [1250, 60]);
});

test("onboarding validation rejects missing price and bad phone", () => {
  const bad = cleanShop({ name: "Test", whatsapp: "123", products: [{ name: "Cake", variants: [{ label: "1 pound", price: 0 }] }] });
  assert.ok(bad.errors.length >= 2);
  const good = cleanShop({ name: "Test", whatsapp: "01712345678", pickup: true, products: [{ name: "Cake", variants: [{ label: "1 pound", price: "৫০০" }] }] });
  assert.equal(good.errors.length, 0);
  assert.equal(good.shop!.products[0].variants[0].price, 500);
});
