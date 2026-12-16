import type { AgentEvent, AgentReply, ChatState, DraftOrder, Lang, Order, Product, Shop } from "../types";
import { dhakaToday, earliestDate, parseDate, prettyDate } from "./dates";
import { findFaq, findPhone, findProducts, findQty, findVariant, findZone, findZoneMatch } from "./match";
import { detectLang, hasAny, money, normalize, num, pick } from "./text";

// The rule engine. Every price, charge and total in a reply comes from the shop's own data here,
// never from an AI model. The optional AI layer (lib/ai.ts) only answers free-form questions.

const W = {
  yes: ["ha", "haa", "hae", "hya", "hyaa", "hum", "yes", "yeah", "yep", "ok", "okay", "oki", "confirm", "confirmed", "done", "sure", "ji", "jee", "thik ache", "thik ase", "hoise", "হ্যাঁ", "হা", "হাঁ", "জি", "জ্বি", "ঠিক আছে", "ওকে", "কনফার্ম", "হ্যা"],
  no: ["na", "no", "nah", "nope", "না", "নাহ"],
  cancel: ["cancel", "batil", "baatil", "thak", "lagbe na", "order korbo na", "বাতিল", "থাক", "লাগবে না"],
  restart: ["notun order", "new order", "abar", "restart", "start again", "নতুন অর্ডার", "আবার"],
  greet: ["hi", "hii", "hello", "helo", "hey", "salam", "assalamu alaikum", "assalamualaikum", "aslm", "slm", "adab", "nomoshkar", "হাই", "হ্যালো", "আসসালামু", "সালাম", "আদাব", "নমস্কার"],
  thanks: ["thanks", "thank you", "thank u", "thx", "tnx", "ty", "dhonnobad", "donnobad", "ধন্যবাদ", "থ্যাংকস"],
  menu: ["menu", "list", "what do you have", "do you have", "what cakes", "cakes", "options", "available", "ki ache", "price list", "dam", "daam", "price", "prices", "rate", "koto", "kto", "item", "items", "ki ki ache", "ki ki pawa jay", "collection", "মেনু", "লিস্ট", "দাম", "কত", "কি কি আছে", "কী কী আছে"],
  order: ["order", "odr", "ordar", "nibo", "nebo", "nite chai", "chai", "lagbe", "book", "booking", "kinbo", "dorkar", "want", "buy", "অর্ডার", "নিবো", "নেব", "নেবো", "চাই", "লাগবে", "কিনবো", "দরকার", "বুক"],
  delivery: ["delivery", "deliver", "home delivery", "charge", "delivery charge", "pathaben", "pathan", "pathano", "area", "courier", "ডেলিভারি", "চার্জ", "পাঠাবেন", "পাঠান", "এলাকা", "কুরিয়ার"],
  payment: ["bkash", "bikash", "nagad", "advance", "payment", "pay", "cod", "cash on delivery", "rocket", "card", "taka kivabe", "বিকাশ", "নগদ", "অগ্রিম", "পেমেন্ট", "অ্যাডভান্স"],
  hours: ["open", "khola", "kokhon khola", "bondho", "closing", "hours", "time", "somoy", "খোলা", "কখন", "বন্ধ", "সময়"],
  location: ["address", "thikana", "kothay", "location", "shop kothay", "pickup", "pick up", "ঠিকানা", "কোথায়", "লোকেশন", "পিকআপ"],
  complaint: ["complain", "complaint", "abhijog", "ovijog", "kharap", "nosto", "problem", "somossa", "deri", "refund", "ferot", "valo na", "bhalo na", "অভিযোগ", "খারাপ", "নষ্ট", "সমস্যা", "দেরি", "ফেরত", "ভালো না"],
  human: ["manush", "owner", "malik", "call", "phone dao", "kotha bolbo", "human", "real person", "admin", "apu ke", "মানুষ", "মালিক", "কথা বলবো", "কল"],
  lead: ["kobe", "kotodin lagbe", "koto ghonta", "kobe pabo", "koto din", "same day", "urgent", "ajkei", "kotokhon lagbe", "কবে পাবো", "কতদিন", "আজকেই", "জরুরি"],
  custom: ["custom", "design", "theme", "photo", "ডিজাইন", "কাস্টম", "থিম", "ছবি"],
  pickup: ["pickup", "pick up", "nije nibo", "nije niye jabo", "dokan theke", "shop theke", "collect", "পিকআপ", "নিজে নিবো", "দোকান থেকে"],
  skip: ["na", "no", "nai", "skip", "kichu na", "lagbe na", "nothing", "না", "নাই", "কিছু না", "লাগবে না"],
};

export function initialState(): ChatState {
  return { lang: "bn", stage: "idle", order: {}, greeted: false, misses: 0 };
}

function label(lang: Lang, s: string): string {
  return lang === "bn" ? num(s, "bn") : s;
}

function product(shop: Shop, id?: string): Product | undefined {
  return shop.products.find((p) => p.id === id);
}

function variantsLine(p: Product, lang: Lang): string {
  return p.variants.map((v) => `${label(lang, v.label)} ${money(v.price, lang)}`).join(", ");
}

function menuText(shop: Shop, lang: Lang): string {
  const lines = shop.products.filter((p) => p.available).map((p) => `• ${p.name}: ${variantsLine(p, lang)}`);
  const head = pick(lang, {
    bn: `${shop.name}-এর দাম:`,
    banglish: `${shop.name} er price list:`,
    en: `${shop.name} price list:`,
  });
  const tail = pick(lang, {
    bn: "কোনটা নিতে চান লিখুন, অর্ডার নিয়ে দিচ্ছি।",
    banglish: "Konta nite chan likhun, order niye dicchi.",
    en: "Tell me which one you'd like and I'll take your order.",
  });
  return `${head}\n${lines.join("\n")}\n\n${tail}`;
}

function zonesText(shop: Shop, lang: Lang): string {
  const lines = shop.zones.map((z) => `• ${z.area.split(",").map((a) => a.trim()).filter((a) => !/[ঀ-৿]/.test(a) || lang === "bn").slice(0, 4).join(", ")}: ${money(z.charge, lang)}`);
  const head = pick(lang, { bn: "Delivery charge:", banglish: "Delivery charge:", en: "Delivery charges:" });
  const pickupLine = shop.pickup
    ? pick(lang, {
        bn: `\nদোকান থেকে নিজে নিলে (pickup) charge নেই: ${shop.pickupAddress}`,
        banglish: `\nShop theke nije nile (pickup) kono charge nai: ${shop.pickupAddress}`,
        en: `\nPickup from the shop is free: ${shop.pickupAddress}`,
      })
    : "";
  return `${head}\n${lines.join("\n")}${pickupLine}`;
}

function paymentText(shop: Shop, lang: Lang): string {
  const methods = shop.paymentMethods.join(", ");
  if (shop.advancePercent > 0) {
    return pick(lang, {
      bn: `অর্ডার নিশ্চিত করতে ${num(shop.advancePercent, "bn")}% অগ্রিম দিতে হয়, বাকিটা delivery-র সময়। Payment: ${methods}।`,
      banglish: `Order confirm korte ${shop.advancePercent}% advance dite hoy, baki ta delivery er somoy. Payment: ${methods}.`,
      en: `A ${shop.advancePercent}% advance confirms the order; the rest is paid on delivery. Payment: ${methods}.`,
    });
  }
  return pick(lang, {
    bn: `কোনো অগ্রিম লাগে না। Payment: ${methods}।`,
    banglish: `Kono advance lagbe na. Payment: ${methods}.`,
    en: `No advance needed. Payment: ${methods}.`,
  });
}

function handoverLink(shop: Shop): string {
  const digits = shop.whatsapp.replace(/\D/g, "").replace(/^0/, "880");
  return `https://wa.me/${digits}`;
}

function handoverText(shop: Shop, lang: Lang): string {
  return pick(lang, {
    bn: `আমি বিষয়টা ${shop.ownerName}-কে জানিয়ে দিচ্ছি, উনি নিজে আপনার সাথে কথা বলবেন। চাইলে সরাসরি WhatsApp করুন: ${handoverLink(shop)}`,
    banglish: `Ami bishoy ta ${shop.ownerName} ke janiye dicchi, uni nije apnar sathe kotha bolben. Chaile direct WhatsApp korun: ${handoverLink(shop)}`,
    en: `I'm passing this to ${shop.ownerName}, who will talk to you personally. You can also WhatsApp directly: ${handoverLink(shop)}`,
  });
}

function earliestFor(p: Product, now: Date): string {
  return earliestDate(now, Math.max(p.leadHours, 0));
}

/** The question we ask for the current stage, with quick-reply buttons. */
function prompt(shop: Shop, st: ChatState, now: Date): { text: string; quick: string[] } {
  const lang = st.lang;
  const o = st.order;
  const p = product(shop, o.productId);
  switch (st.stage) {
    case "product":
      return {
        text: pick(lang, { bn: "কোন item নিতে চান?", banglish: "Kon item nite chan?", en: "Which item would you like?" }),
        quick: shop.products.filter((x) => x.available).slice(0, 6).map((x) => x.name),
      };
    case "variant":
      return {
        text: pick(lang, {
          bn: `${p!.name} কোন size নেবেন? ${variantsLine(p!, lang)}`,
          banglish: `${p!.name} kon size niben? ${variantsLine(p!, lang)}`,
          en: `Which size of ${p!.name}? ${variantsLine(p!, lang)}`,
        }),
        quick: p!.variants.map((v) => v.label),
      };
    case "date": {
      const first = earliestFor(p!, now);
      const today = dhakaToday(now);
      const quick: string[] = [];
      if (first <= today) quick.push(pick(lang, { bn: "আজ", banglish: "Aj", en: "Today" }));
      quick.push(pick(lang, { bn: "আগামীকাল", banglish: "Kal", en: "Tomorrow" }));
      quick.push(pick(lang, { bn: "পরশু", banglish: "Porshu", en: "Day after tomorrow" }));
      return {
        text: pick(lang, {
          bn: `কোন তারিখে লাগবে? সবচেয়ে আগে ${prettyDate(first, "bn")} দিতে পারবো।`,
          banglish: `Kon tarikh e lagbe? Shobcheye age ${prettyDate(first, lang)} dite parbo.`,
          en: `Which date do you need it? The earliest we can do is ${prettyDate(first, lang)}.`,
        }),
        quick,
      };
    }
    case "note":
      return shop.type === "cake"
        ? {
            text: pick(lang, {
              bn: `কেকের উপর কিছু লেখা লাগবে${p?.flavours ? `, বা flavour (${p.flavours})` : ""}? না লাগলে "না" লিখুন।`,
              banglish: `Cake er upor kichu lekha lagbe${p?.flavours ? `, ba flavour (${p.flavours})` : ""}? Na lagle "na" likhun.`,
              en: `Anything to write on the cake${p?.flavours ? `, or a flavour (${p.flavours})` : ""}? Type "no" if not.`,
            }),
            quick: [pick(lang, { bn: "না", banglish: "Na", en: "No" }), "Happy Birthday"],
          }
        : {
            text: pick(lang, {
              bn: `রান্নায় বিশেষ কিছু চান (যেমন কম ঝাল)? না হলে "না" লিখুন।`,
              banglish: `Rannay special kichu chan (jemon kom jhal)? Na hole "na" likhun.`,
              en: `Any special request (for example, less spicy)? Type "no" if not.`,
            }),
            quick: [pick(lang, { bn: "না", banglish: "Na", en: "No" }), pick(lang, { bn: "কম ঝাল", banglish: "Kom jhal", en: "Less spicy" })],
          };
    case "area": {
      const quick = shop.zones.slice(0, 4).map((z) => z.area.split(",")[0].trim());
      if (shop.pickup) quick.push("Pickup");
      return {
        text:
          pick(lang, {
            bn: shop.pickup ? "কোন এলাকায় delivery নেবেন? নাকি দোকান থেকে pickup?" : "কোন এলাকায় delivery নেবেন?",
            banglish: shop.pickup ? "Kon area te delivery niben? Naki shop theke pickup?" : "Kon area te delivery niben?",
            en: shop.pickup ? "Which area should we deliver to? Or will you pick it up?" : "Which area should we deliver to?",
          }) +
          "\n\n" +
          zonesText(shop, lang),
        quick,
      };
    }
    case "contact":
      return {
        text: pick(lang, {
          bn: "আপনার নাম আর মোবাইল নম্বর দিন (যেমন: রিয়া 01XXXXXXXXX)।",
          banglish: "Apnar nam ar mobile number din (jemon: Ria 01XXXXXXXXX).",
          en: "Please share your name and mobile number (for example: Ria 01XXXXXXXXX).",
        }),
        quick: [],
      };
    case "address":
      return {
        text: pick(lang, {
          bn: "পুরো ঠিকানা দিন (বাসা, রোড, এলাকা)।",
          banglish: "Puro thikana din (basa, road, area).",
          en: "Please share the full address (house, road, area).",
        }),
        quick: [],
      };
    case "confirm":
      return { text: summary(shop, st), quick: [pick(lang, { bn: "হ্যাঁ, কনফার্ম", banglish: "Ha, confirm", en: "Yes, confirm" }), pick(lang, { bn: "বাতিল", banglish: "Batil", en: "Cancel" })] };
    default:
      return { text: "", quick: defaultQuick(shop, lang) };
  }
}

function defaultQuick(shop: Shop, lang: Lang): string[] {
  return [
    pick(lang, { bn: "দাম কত?", banglish: "Dam koto?", en: "Prices?" }),
    pick(lang, { bn: "অর্ডার করবো", banglish: "Order korbo", en: "I want to order" }),
    pick(lang, { bn: "Delivery charge", banglish: "Delivery charge", en: "Delivery charge" }),
    pick(lang, { bn: "মানুষের সাথে কথা", banglish: "Manusher sathe kotha", en: "Talk to a person" }),
  ];
}

export interface Totals {
  unit: number;
  qty: number;
  delivery: number;
  total: number;
  advance: number;
}

export function totals(shop: Shop, o: DraftOrder): Totals {
  const p = product(shop, o.productId)!;
  const unit = p.variants[o.variantIdx ?? 0].price;
  const qty = o.qty ?? 1;
  const delivery = o.fulfil === "delivery" && o.zoneIdx !== undefined ? shop.zones[o.zoneIdx].charge : 0;
  const total = unit * qty + delivery;
  const advance = Math.round((total * shop.advancePercent) / 100);
  return { unit, qty, delivery, total, advance };
}

function summary(shop: Shop, st: ChatState): string {
  const lang = st.lang;
  const o = st.order;
  const p = product(shop, o.productId)!;
  const v = p.variants[o.variantIdx ?? 0];
  const t = totals(shop, o);
  const where =
    o.fulfil === "pickup"
      ? pick(lang, { bn: `Pickup: ${shop.pickupAddress}`, banglish: `Pickup: ${shop.pickupAddress}`, en: `Pickup: ${shop.pickupAddress}` })
      : `${pick(lang, { bn: "ঠিকানা", banglish: "Thikana", en: "Address" })}: ${o.address}`;
  const lines = [
    pick(lang, { bn: "অর্ডারের সারাংশ:", banglish: "Order summary:", en: "Order summary:" }),
    `• ${p.name}, ${label(lang, v.label)} × ${num(t.qty, lang)} = ${money(t.unit * t.qty, lang)}`,
    `• ${pick(lang, { bn: "তারিখ", banglish: "Tarikh", en: "Date" })}: ${prettyDate(o.date!, lang)}`,
    o.note ? `• ${pick(lang, { bn: "বিশেষ নির্দেশ", banglish: "Special note", en: "Note" })}: ${o.note}` : "",
    `• ${where}`,
    `• Delivery charge: ${money(t.delivery, lang)}`,
    `• ${pick(lang, { bn: "মোট", banglish: "Total", en: "Total" })}: ${money(t.total, lang)}`,
    shop.advancePercent > 0
      ? `• ${pick(lang, { bn: "অগ্রিম", banglish: "Advance", en: "Advance" })} (${num(shop.advancePercent, lang)}%): ${money(t.advance, lang)}`
      : "",
    `• ${o.name}, ${num(o.phone ?? "", lang)}`,
    "",
    pick(lang, {
      bn: `সব ঠিক থাকলে "হ্যাঁ" লিখুন।`,
      banglish: `Shob thik thakle "ha" likhun.`,
      en: `If everything is right, type "yes".`,
    }),
  ];
  return lines.filter((l, i) => l !== "" || i === lines.length - 2).join("\n");
}

function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function buildOrder(shop: Shop, o: DraftOrder, now: Date): Order {
  const p = product(shop, o.productId)!;
  const v = p.variants[o.variantIdx ?? 0];
  const t = totals(shop, o);
  return {
    id: newId("ord"),
    shopId: shop.id,
    createdAt: now.toISOString(),
    productName: p.name,
    variantLabel: v.label,
    unitPrice: t.unit,
    qty: t.qty,
    date: o.date!,
    note: o.note ?? "",
    fulfil: o.fulfil ?? "pickup",
    area: o.fulfil === "delivery" && o.zoneIdx !== undefined ? shop.zones[o.zoneIdx].area.split(",")[0].trim() : "Pickup",
    deliveryCharge: t.delivery,
    total: t.total,
    advance: t.advance,
    name: o.name ?? "",
    phone: o.phone ?? "",
    address: o.fulfil === "pickup" ? shop.pickupAddress : o.address ?? "",
    status: "test-confirmed",
    paymentStatus: "advance-pending-test",
  };
}

/** Advance from the current stage to the next missing piece. */
function nextStage(o: DraftOrder): ChatState["stage"] {
  if (!o.productId) return "product";
  if (o.variantIdx === undefined) return "variant";
  if (!o.date) return "date";
  if (o.note === undefined) return "note";
  if (!o.fulfil) return "area";
  if (!o.name || !o.phone) return "contact";
  if (o.fulfil === "delivery" && !o.address) return "address";
  return "confirm";
}

/** Answers that can be given at any time. Returns null when none applies. */
function sideAnswer(shop: Shop, text: string, lang: Lang, now: Date): { text: string; intent: string } | null {
  const faq = findFaq(shop, text);
  const strongFaq = faq !== null && !hasAny(text, [...W.delivery, ...W.payment]);
  if (strongFaq) return { text: shop.faqs[faq!].a, intent: "faq" };
  if (hasAny(text, W.payment)) return { text: paymentText(shop, lang), intent: "payment" };
  if (hasAny(text, W.delivery)) {
    const zm = findZoneMatch(shop, text);
    if (zm) {
      const z = shop.zones[zm.i];
      return {
        text: pick(lang, {
          bn: `হ্যাঁ, ${zm.name} এলাকায় delivery হয়, charge ${money(z.charge, lang)}।`,
          banglish: `Ji, ${zm.name} e delivery hoy, charge ${money(z.charge, lang)}.`,
          en: `Yes, we deliver to ${zm.name}. The charge is ${money(z.charge, lang)}.`,
        }),
        intent: "delivery",
      };
    }
    return {
      text:
        zonesText(shop, lang) +
        "\n" +
        pick(lang, {
          bn: "এই তালিকার বাইরে এখন delivery নেই। অন্য এলাকা হলে \"মানুষ\" লিখুন, মালিক দেখবেন।",
          banglish: "Ei list er baire ekhon delivery nai. Onno area hole \"manush\" likhun, malik dekhben.",
          en: "We don't deliver outside this list yet. For another area, type \"person\" and the owner will check.",
        }),
      intent: "delivery",
    };
  }
  if (hasAny(text, W.lead)) {
    const lines = shop.products
      .filter((p) => p.available)
      .map((p) => `• ${p.name}: ${pick(lang, { bn: `${num(p.leadHours, "bn")} ঘণ্টা আগে`, banglish: `${p.leadHours} ghonta age`, en: `${p.leadHours} hours ahead` })}`);
    return {
      text:
        pick(lang, { bn: "কতক্ষণ আগে অর্ডার দিতে হবে:", banglish: "Koto ghonta age order dite hobe:", en: "How far ahead to order:" }) +
        "\n" +
        lines.join("\n") +
        "\n" +
        pick(lang, {
          bn: `আজ অর্ডার দিলে ${prettyDate(earliestDate(now, Math.min(...shop.products.map((p) => p.leadHours))), "bn")} থেকে পাবেন।`,
          banglish: `Aj order dile ${prettyDate(earliestDate(now, Math.min(...shop.products.map((p) => p.leadHours))), lang)} theke paben.`,
          en: `Order today and the earliest is ${prettyDate(earliestDate(now, Math.min(...shop.products.map((p) => p.leadHours))), lang)}.`,
        }),
      intent: "lead",
    };
  }
  if (hasAny(text, W.hours)) return { text: `${shop.hours}`, intent: "hours" };
  if (hasAny(text, W.location)) {
    return {
      text: pick(lang, { bn: `আমাদের ঠিকানা: ${shop.address}`, banglish: `Amader thikana: ${shop.address}`, en: `Our address: ${shop.address}` }),
      intent: "location",
    };
  }
  if (hasAny(text, ["cancel policy", "batil korle", "বাতিল করলে", "cancel korle"])) return { text: shop.cancellationPolicy, intent: "cancel-policy" };
  if (hasAny(text, W.menu)) return { text: menuText(shop, lang), intent: "menu" };
  if (hasAny(text, W.custom) && shop.customPolicy) return { text: shop.customPolicy, intent: "custom" };
  if (faq !== null) return { text: shop.faqs[faq].a, intent: "faq" };
  return null;
}

/** Try to use the message to fill the current stage. Returns an error text when the input is not acceptable. */
function fillStage(shop: Shop, st: ChatState, text: string, now: Date): { ok: boolean; error?: string } {
  const lang = st.lang;
  const o = st.order;
  const p = product(shop, o.productId);
  const n = normalize(text);
  switch (st.stage) {
    case "product": {
      const found = findProducts(shop, text);
      if (found.length === 1) {
        o.productId = found[0].id;
        const vi = findVariant(found[0], text);
        if (vi !== null) o.variantIdx = vi;
        const q = findQty(text);
        if (q) o.qty = q;
        return { ok: true };
      }
      if (found.length > 1) {
        return {
          ok: false,
          error: pick(lang, {
            bn: `কোনটা বোঝাচ্ছেন: ${found.map((f) => f.name).join(" নাকি ")}?`,
            banglish: `Konta bujhacchen: ${found.map((f) => f.name).join(" naki ")}?`,
            en: `Which one do you mean: ${found.map((f) => f.name).join(" or ")}?`,
          }),
        };
      }
      return { ok: false };
    }
    case "variant": {
      const vi = findVariant(p!, text);
      if (vi === null) return { ok: false };
      o.variantIdx = vi;
      const q = findQty(text);
      if (q) o.qty = q;
      return { ok: true };
    }
    case "date": {
      const d = parseDate(n, now);
      if (!d) return { ok: false };
      const first = earliestFor(p!, now);
      if (d < first) {
        return {
          ok: false,
          error: pick(lang, {
            bn: `দুঃখিত, ${p!.name} বানাতে ${num(p!.leadHours, "bn")} ঘণ্টা লাগে। সবচেয়ে আগে ${prettyDate(first, "bn")} দিতে পারবো। অন্য তারিখ বলুন।`,
            banglish: `Sorry, ${p!.name} banate ${p!.leadHours} ghonta lage. Shobcheye age ${prettyDate(first, lang)} dite parbo. Onno tarikh bolun.`,
            en: `Sorry, ${p!.name} needs ${p!.leadHours} hours. The earliest is ${prettyDate(first, lang)}. Please pick another date.`,
          }),
        };
      }
      o.date = d;
      return { ok: true };
    }
    case "note": {
      if (hasAny(text, W.skip) && n.split(" ").length <= 3) o.note = "";
      else o.note = text.trim().slice(0, 200);
      return { ok: true };
    }
    case "area": {
      if (shop.pickup && hasAny(text, W.pickup)) {
        o.fulfil = "pickup";
        return { ok: true };
      }
      const zi = findZone(shop, text);
      if (zi === null) {
        if (n.length >= 3 && !sideAnswer(shop, text, lang, now)) {
          return {
            ok: false,
            error: pick(lang, {
              bn: `দুঃখিত, এই এলাকায় এখন delivery নেই।${shop.pickup ? " চাইলে দোকান থেকে pickup নিতে পারেন।" : ""} অন্য এলাকা হলে নিচের list থেকে বলুন, না হলে "মানুষ" লিখুন, মালিক নিজে দেখবেন।`,
              banglish: `Sorry, ei area te ekhon delivery nai.${shop.pickup ? " Chaile shop theke pickup nite paren." : ""} Niche list theke area bolun, na hole "manush" likhun, malik nije dekhben.`,
              en: `Sorry, we don't deliver there yet.${shop.pickup ? " You can pick up from the shop." : ""} Choose an area from the list, or type "person" and the owner will check.`,
            }),
          };
        }
        return { ok: false };
      }
      o.fulfil = "delivery";
      o.zoneIdx = zi;
      return { ok: true };
    }
    case "contact": {
      const phone = findPhone(text);
      const name = text
        .replace(/(?:\+?88)?0?1[3-9][\d\s-]{8,12}/g, " ")
        .replace(/[০-৯]{11}/g, " ")
        .replace(/(amar nam|amar name|name|nam|my name is|আমার নাম|নাম|number|nombor|নম্বর|phone|ফোন)[:\s]*/gi, " ")
        .replace(/[,।.:\-]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      if (phone) o.phone = phone;
      if (name.length >= 2 && name.length <= 40 && !/\d/.test(name)) o.name = name;
      if (o.phone && o.name) return { ok: true };
      if (!o.phone && o.name)
        return { ok: false, error: pick(lang, { bn: "ধন্যবাদ। এবার ১১ সংখ্যার মোবাইল নম্বরটা দিন (01 দিয়ে শুরু)।", banglish: "Thanks. Ebar 11 digit er mobile number ta din (01 diye shuru).", en: "Thanks. Now your 11-digit mobile number (starts with 01)." }) };
      if (o.phone && !o.name)
        return { ok: false, error: pick(lang, { bn: "নম্বর পেয়েছি। আপনার নামটা বলুন।", banglish: "Number peyechi. Apnar nam ta bolun.", en: "Got the number. What's your name?" }) };
      return { ok: false };
    }
    case "address": {
      if (text.trim().length < 6) return { ok: false };
      o.address = text.trim().slice(0, 250);
      return { ok: true };
    }
    default:
      return { ok: false };
  }
}

function startOrder(st: ChatState, p?: Product, text?: string): void {
  st.order = {};
  if (p) {
    st.order.productId = p.id;
    const vi = text ? findVariant(p, text) : null;
    if (vi !== null) st.order.variantIdx = vi;
    const q = text ? findQty(text) : null;
    if (q) st.order.qty = q;
  }
}

function productInfo(p: Product, lang: Lang): string {
  const lead = pick(lang, {
    bn: `${num(p.leadHours, "bn")} ঘণ্টা আগে অর্ডার দিতে হয়।`,
    banglish: `${p.leadHours} ghonta age order dite hoy.`,
    en: `Please order ${p.leadHours} hours ahead.`,
  });
  const fl = p.flavours ? ` Flavour: ${p.flavours}.` : "";
  return `${p.name}: ${variantsLine(p, lang)}.${p.note ? " " + p.note : ""}${fl} ${lead}\n${pick(lang, {
    bn: "অর্ডার করতে চাইলে বলুন।",
    banglish: "Order korte chaile bolun.",
    en: "Want me to take an order?",
  })}`;
}

export interface EngineResult extends AgentReply {
  /** True when the rules could not answer and an AI answer may be tried instead. */
  unknown: boolean;
}

/** Main entry: one customer message in, one agent reply out. Pure function: no network, no storage. */
export function respond(shop: Shop, prev: ChatState, message: string, now: Date = new Date()): EngineResult {
  const st: ChatState = JSON.parse(JSON.stringify(prev));
  const text = message.trim().slice(0, 500);
  const events: AgentEvent[] = [];
  const out = (reply: string, intent: string, quick?: string[], unknown = false): EngineResult => ({
    reply,
    state: st,
    quickReplies: quick ?? (st.stage === "idle" ? defaultQuick(shop, st.lang) : prompt(shop, st, now).quick),
    events,
    intent,
    source: "rules",
    unknown,
  });
  const handover = (reason: string): EngineResult => {
    events.push({ type: "handover", handover: { id: newId("hdv"), shopId: shop.id, createdAt: now.toISOString(), reason, lastMessage: text } });
    st.stage = "idle";
    st.order = {};
    st.misses = 0;
    return out(handoverText(shop, st.lang), "handover");
  };

  // Opening message of a new chat.
  if (text === "__start__") {
    st.greeted = true;
    return out(
      pick(st.lang, {
        bn: `আসসালামু আলাইকুম! আমি ${shop.name}-এর AI সহকারী (test mode)। দাম, অর্ডার আর delivery নিয়ে জিজ্ঞেস করুন। মানুষের সাথে কথা বলতে চাইলে "মানুষ" লিখুন। এই চ্যাট সংরক্ষণ করা হয়।`,
        banglish: `Assalamu alaikum! Ami ${shop.name} er AI assistant (test mode). Dam, order ar delivery niye jiggesh korun. Manusher sathe kotha bolte "manush" likhun.`,
        en: `Hello! I'm the AI assistant of ${shop.name} (test mode). Ask me about prices, orders and delivery. Type "person" to talk to a human.`,
      }),
      "greet",
    );
  }

  st.lang = detectLang(text, st.lang);
  const lang = st.lang;

  // Always available: human, complaint.
  if (hasAny(text, [...W.human, "person", "talk to a person"])) return handover("customer asked for a person");
  if (hasAny(text, W.complaint)) return handover("complaint or refund");

  // In the middle of an order.
  if (st.stage !== "idle") {
    if (st.stage === "confirm") {
      if (hasAny(text, W.yes) && !hasAny(text, W.cancel)) {
        const order = buildOrder(shop, st.order, now);
        events.push({ type: "order", order });
        const big = order.total > shop.handoverAbove;
        if (big) {
          events.push({
            type: "handover",
            handover: { id: newId("hdv"), shopId: shop.id, createdAt: now.toISOString(), reason: `large order ${order.total} BDT`, lastMessage: text },
          });
        }
        st.stage = "idle";
        st.order = {};
        st.misses = 0;
        const pay =
          order.advance > 0
            ? pick(lang, {
                bn: `\n\nTEST MODE: এখন কোনো টাকা পাঠাবেন না। আসল চালু হলে এখানে ${money(order.advance, lang)} অগ্রিমের bKash/Nagad payment link আসবে।`,
                banglish: `\n\nTEST MODE: ekhon kono taka pathaben na. Asol chalu hole ekhane ${money(order.advance, lang)} advance er bKash/Nagad payment link ashbe.`,
                en: `\n\nTEST MODE: please don't send money. In live mode a bKash/Nagad link for the ${money(order.advance, lang)} advance appears here.`,
              })
            : "";
        const bigLine = big
          ? pick(lang, {
              bn: `\nবড় অর্ডার, তাই ${shop.ownerName} নিজে ফোন করে নিশ্চিত করবেন।`,
              banglish: `\nBoro order, tai ${shop.ownerName} nije phone kore confirm korben.`,
              en: `\nThis is a large order, so ${shop.ownerName} will call to confirm.`,
            })
          : "";
        return out(
          pick(lang, {
            bn: `ধন্যবাদ! আপনার অর্ডার নেওয়া হয়েছে। অর্ডার নম্বর: ${order.id}। মোট ${money(order.total, lang)}।`,
            banglish: `Thank you! Apnar order neya hoyeche. Order number: ${order.id}. Total ${money(order.total, lang)}.`,
            en: `Thank you! Your order is placed. Order number: ${order.id}. Total ${money(order.total, lang)}.`,
          }) +
            bigLine +
            pay,
          "order-confirmed",
        );
      }
      if (hasAny(text, [...W.no, ...W.cancel])) {
        st.stage = "idle";
        st.order = {};
        return out(
          pick(lang, {
            bn: `ঠিক আছে, অর্ডারটা বাতিল করলাম। কিছু বদলাতে চাইলে "অর্ডার করবো" লিখে আবার শুরু করুন।`,
            banglish: `Thik ache, order ta batil korlam. Kichu bodlate chaile "order korbo" likhe abar shuru korun.`,
            en: `Okay, I've cancelled that order. To change something, type "I want to order" and start again.`,
          }),
          "order-cancelled",
        );
      }
    }

    const cancelWords = st.stage === "note" ? ["cancel", "batil", "বাতিল", "order korbo na"] : W.cancel;
    if (st.stage !== "confirm" && hasAny(text, cancelWords)) {
      st.stage = "idle";
      st.order = {};
      return out(pick(lang, { bn: "ঠিক আছে, অর্ডার বাতিল করলাম।", banglish: "Thik ache, order batil korlam.", en: "Okay, order cancelled." }), "order-cancelled");
    }
    if (hasAny(text, W.restart)) {
      startOrder(st);
      st.stage = "product";
      const pr = prompt(shop, st, now);
      return out(pr.text, "order-restart", pr.quick);
    }

    const filled = st.stage === "confirm" ? { ok: false } : fillStage(shop, st, text, now);
    if (filled.ok) {
      st.misses = 0;
      st.stage = nextStage(st.order);
      const p = product(shop, st.order.productId)!;
      const pr = prompt(shop, st, now);
      const ack =
        st.stage === "variant" || (st.stage === "date" && prev.stage === "product")
          ? pick(lang, { bn: `${p.name}, দারুণ পছন্দ! `, banglish: `${p.name}, darun choice! `, en: `${p.name}, great choice! ` })
          : "";
      return out(ack + pr.text, `order-${prev.stage}`, pr.quick);
    }
    if ("error" in filled && filled.error) {
      return out(filled.error, `order-${st.stage}-retry`, prompt(shop, st, now).quick);
    }
    const side = sideAnswer(shop, text, lang, now);
    const pr = prompt(shop, st, now);
    if (side && side.intent === "delivery" && st.stage === "area") return out(pr.text, side.intent, pr.quick);
    if (side) return out(`${side.text}\n\n${pr.text}`, side.intent, pr.quick);
    st.misses += 1;
    if (st.misses >= 3) return handover("agent could not understand during order");
    const help = pick(lang, { bn: "দুঃখিত, বুঝতে পারিনি। ", banglish: "Sorry, bujhte parini. ", en: "Sorry, I didn't catch that. " });
    return out(help + pr.text, `order-${st.stage}-miss`, pr.quick);
  }

  // Idle: work out what the customer wants.
  if (hasAny(text, ["batil", "cancel", "বাতিল"]) && hasAny(text, ["order", "অর্ডার", "odr"])) {
    const h = handover("customer wants to cancel an order");
    h.reply = (shop.cancellationPolicy ? shop.cancellationPolicy + "\n\n" : "") + h.reply;
    h.intent = "cancel-existing";
    return h;
  }
  const found = findProducts(shop, text);
  const wantsOrder = hasAny(text, W.order);
  if (found.length === 1 && wantsOrder) {
    startOrder(st, found[0], text);
    st.stage = nextStage(st.order);
    const pr = prompt(shop, st, now);
    return out(pick(lang, { bn: `${found[0].name}, দারুণ পছন্দ! `, banglish: `${found[0].name}, darun choice! `, en: `${found[0].name}, great choice! ` }) + pr.text, "order-start", pr.quick);
  }
  if (found.length === 1) st.lastProductId = found[0].id;
  if (found.length >= 1 && !wantsOrder) {
    const side = sideAnswer(shop, text, lang, now);
    if (side && side.intent !== "menu" && side.intent !== "custom") {
      return out(side.text, side.intent);
    }
    return out(
      found.map((p) => productInfo(p, lang)).join("\n\n"),
      "product-info",
      [pick(lang, { bn: `${found[0].name} অর্ডার করবো`, banglish: `${found[0].name} order korbo`, en: `Order ${found[0].name}` }), ...defaultQuick(shop, lang).slice(0, 2)],
    );
  }
  const early = sideAnswer(shop, text, lang, now);
  if (wantsOrder && early && ["lead", "payment", "delivery", "faq", "cancel-policy", "hours", "location"].includes(early.intent)) {
    return out(early.text, early.intent);
  }
  if (wantsOrder) {
    const last = product(shop, st.lastProductId);
    if (last && found.length === 0) {
      startOrder(st, last, text);
      st.stage = nextStage(st.order);
      const pr = prompt(shop, st, now);
      return out(pick(lang, { bn: `${last.name}, দারুণ পছন্দ! `, banglish: `${last.name}, darun choice! `, en: `${last.name}, great choice! ` }) + pr.text, "order-start", pr.quick);
    }
    startOrder(st);
    st.stage = "product";
    const pr = prompt(shop, st, now);
    return out(pr.text, "order-start", pr.quick);
  }
  const side = sideAnswer(shop, text, lang, now);
  if (side) {
    st.misses = 0;
    return out(side.text, side.intent);
  }
  if (hasAny(text, W.thanks)) {
    return out(pick(lang, { bn: "আপনাকেও ধন্যবাদ! আর কিছু লাগলে জানাবেন।", banglish: "Apnakeo dhonnobad! Ar kichu lagle janaben.", en: "You're welcome! Let me know if you need anything else." }), "thanks");
  }
  if (hasAny(text, W.greet)) {
    st.greeted = true;
    return out(
      pick(lang, {
        bn: `ওয়ালাইকুম আসসালাম! ${shop.name}-এ স্বাগতম। দাম জানতে, অর্ডার দিতে বা delivery নিয়ে জানতে লিখুন।`,
        banglish: `Walaikum assalam! ${shop.name} e shagotom. Dam, order ba delivery niye jante likhun.`,
        en: `Hello! Welcome to ${shop.name}. Ask about prices, orders or delivery.`,
      }),
      "greet",
    );
  }
  st.misses += 1;
  if (st.misses >= 3) return handover("agent could not understand");
  return out(
    pick(lang, {
      bn: `দুঃখিত, প্রশ্নটা ঠিক বুঝতে পারিনি। দাম, অর্ডার, delivery বা payment নিয়ে জিজ্ঞেস করুন, অথবা "মানুষ" লিখুন, ${shop.ownerName} নিজে উত্তর দেবেন।`,
      banglish: `Sorry, proshno ta thik bujhte parini. Dam, order, delivery ba payment niye jiggesh korun, othoba "manush" likhun, ${shop.ownerName} nije uttor diben.`,
      en: `Sorry, I didn't understand. Ask about prices, orders, delivery or payment, or type "person" and ${shop.ownerName} will reply.`,
    }),
    "unknown",
    undefined,
    true,
  );
}

/** Every number the shop's own data allows the agent to say. Used to check AI answers. */
export function allowedNumbers(shop: Shop): Set<number> {
  const set = new Set<number>();
  const add = (s: string) => {
    for (const m of s.replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d))).match(/\d[\d,]*(\.\d+)?/g) || []) set.add(Number(m.replace(/,/g, "")));
  };
  for (const p of shop.products) {
    p.variants.forEach((v) => {
      set.add(v.price);
      add(v.label);
    });
    set.add(p.leadHours);
    add(p.note);
    add(p.name);
    add(p.flavours);
  }
  shop.zones.forEach((z) => {
    set.add(z.charge);
    add(z.area);
  });
  set.add(shop.advancePercent);
  [shop.hours, shop.address, shop.about, shop.pickupAddress, shop.cancellationPolicy, shop.customPolicy, shop.whatsapp, shop.name].forEach(add);
  shop.faqs.forEach((f) => {
    add(f.q);
    add(f.a);
  });
  set.add(Number(shop.whatsapp.replace(/\D/g, "")));
  return set;
}
