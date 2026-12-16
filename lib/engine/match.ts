import type { Product, Shop } from "../types";
import { close, normalize, tokens } from "./text";

// Words that appear in many product names, so they cannot identify one product alone.
const GENERIC = new Set([
  "cake", "kek", "কেক", "pound", "পাউন্ড", "box", "বক্স", "the", "ta", "ti", "er", "ar", "plate", "প্লেট",
  "kg", "half", "and", "with", "design", "birthday", "বার্থডে", "জন্মদিন", "কেকের", "keker", "cakes",
  "কেকটা", "cake ta", "ta", "khabar", "খাবার", "item",
]);

function aliasList(p: Product): string[] {
  return [p.name, ...p.aliases.split(",")].map((a) => normalize(a)).filter(Boolean);
}

/** Score how strongly a message points to a product. 0 means no match. */
function productScore(msg: string, msgTokens: string[], p: Product): number {
  let best = 0;
  const padded = " " + msg + " ";
  for (const alias of aliasList(p)) {
    const isBn = /[ঀ-৿]/.test(alias);
    if (isBn ? msg.includes(alias) : padded.includes(" " + alias + " ")) {
      best = Math.max(best, 10 + alias.length);
      continue;
    }
    const words = alias.split(" ").filter((w) => !GENERIC.has(w) && w.length >= 3);
    if (words.length === 0) continue;
    let hit = 0;
    for (const w of words) {
      if (msgTokens.some((t) => !GENERIC.has(t) && close(t, w))) hit++;
    }
    if (hit === words.length) best = Math.max(best, 5 + hit);
    else if (hit > 0) best = Math.max(best, 2 + hit);
  }
  return best;
}

export function findProducts(shop: Shop, text: string): Product[] {
  const msg = normalize(text);
  const msgTokens = tokens(text);
  const scored = shop.products
    .filter((p) => p.available)
    .map((p) => ({ p, s: productScore(msg, msgTokens, p) }))
    .filter((x) => x.s >= 5)
    .sort((a, b) => b.s - a.s);
  if (scored.length === 0) return [];
  const top = scored[0].s;
  return scored.filter((x) => x.s === top).map((x) => x.p);
}

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, twelve: 12,
  ek: 1, ak: 1, dui: 2, du: 2, tin: 3, char: 4, pach: 5, panch: 5, choy: 6, baro: 12,
  এক: 1, দুই: 2, দু: 2, তিন: 3, চার: 4, পাঁচ: 5, ছয়: 6, বারো: 12,
};

const HALF_WORDS = ["half", "haf", "hap", "adha", "আধা", "হাফ", "আধ"];

/** Pick a variant from text like "2 pound", "dui pound", "half kg", "12 pcs", or "2nd one". */
export function findVariant(p: Product, text: string): number | null {
  const msg = normalize(text);
  const labels = p.variants.map((v) => normalize(v.label));
  // exact label inside message
  for (let i = 0; i < labels.length; i++) {
    if (labels[i] && (" " + msg + " ").includes(" " + labels[i] + " ")) return i;
  }
  const wantsHalf = HALF_WORDS.some((h) => msg.includes(h));
  if (wantsHalf) {
    const i = labels.findIndex((l) => HALF_WORDS.some((h) => l.includes(h)) || /\b500\s*g/.test(l));
    if (i >= 0) return i;
  }
  // "2ta" / "২টা" / "duita" is a quantity, not a size, so leave those out here.
  const sizeText = msg.replace(/\d+\s*(?:ta|ti|টা|টি)(?= |$)/g, " ");
  const nums: number[] = (sizeText.match(/\d+(\.\d+)?/g) || []).map(Number);
  for (const w of tokens(text)) {
    if (NUMBER_WORDS[w] !== undefined) nums.push(NUMBER_WORDS[w]);
  }
  for (const n of nums) {
    const i = labels.findIndex((l) => {
      const ln = l.match(/\d+(\.\d+)?/);
      return ln !== null && Number(ln[0]) === n && !HALF_WORDS.some((h) => l.includes(h));
    });
    if (i >= 0) return i;
  }
  // "1st", "first", "prothom", "২য়" style picks from the list we showed
  const ordinals: Array<[RegExp, number]> = [
    [/(^| )(1st|first|prothom|প্রথম|1 no|১ নং)( |$)/, 0],
    [/(^| )(2nd|second|ditio|ditiyo|দ্বিতীয়|2 no)( |$)/, 1],
    [/(^| )(3rd|third|tritio|তৃতীয়|3 no)( |$)/, 2],
  ];
  for (const [re, i] of ordinals) if (re.test(msg) && i < labels.length) return i;
  if (p.variants.length === 1) return 0;
  return null;
}

/** Quantity like "2ta", "২টা", "3 pcs", "x2". Defaults to null when not stated. */
export function findQty(text: string): number | null {
  const msg = normalize(text);
  const m = msg.match(/(?:^| |x)(\d{1,2})\s*(?:ta|ti|টা|টি|pis|box|boxes|বক্স|piece|pieces)(?: |$)/);
  if (m) return Number(m[1]);
  const x = msg.match(/(?:^| )x\s?(\d{1,2})(?: |$)/);
  if (x) return Number(x[1]);
  for (const w of msg.split(" ")) {
    const m2 = w.match(/^(.+?)(?:ta|ti|টা|টি)$/);
    if (m2 && NUMBER_WORDS[m2[1]] !== undefined && NUMBER_WORDS[m2[1]] > 1) return NUMBER_WORDS[m2[1]];
  }
  return null;
}

export function findZone(shop: Shop, text: string): number | null {
  const m = findZoneMatch(shop, text);
  return m ? m.i : null;
}

/** Which delivery zone the text names, and the exact area name that matched. */
export function findZoneMatch(shop: Shop, text: string): { i: number; name: string } | null {
  const msg = normalize(text);
  const msgTokens = tokens(text);
  let best: { i: number; s: number; name: string } | null = null;
  shop.zones.forEach((z, i) => {
    for (const raw of z.area.split(",").map((a) => a.trim()).filter(Boolean)) {
      const name = normalize(raw);
      const isBn = /[ঀ-৿]/.test(name);
      let s = 0;
      if (isBn ? msg.includes(name) : (" " + msg + " ").includes(" " + name + " ")) s = 10 + name.length;
      else {
        const words = name.split(" ").filter((w) => w.length >= 4);
        if (words.length && words.every((w) => msgTokens.some((t) => close(t, w)))) s = 5 + words.length;
      }
      if (s > 0 && (!best || s > best.s)) best = { i, s, name: raw };
    }
  });
  if (!best) return null;
  const b = best as { i: number; s: number; name: string };
  return { i: b.i, name: b.name };
}

const STOP = new Set([
  ...GENERIC, "dam", "daam", "price", "দাম", "কত", "kto", "pabo", "jabe", "যাবে", "পাবো", "ki", "koto", "ache", "hobe", "apni", "apnar", "ami", "amar", "the", "is", "do", "you", "a", "an", "can",
  "কি", "কী", "আছে", "হবে", "আমি", "আমার", "আপনি", "আপনার", "এর", "না", "ta", "e", "er", "ar", "o",
]);

/** Find a FAQ the message is asking about, by shared words. */
export function findFaq(shop: Shop, text: string): number | null {
  const msgTokens = tokens(text).filter((t) => !STOP.has(t) && t.length >= 2);
  if (msgTokens.length === 0) return null;
  let best = { i: -1, s: 0 };
  shop.faqs.forEach((f, i) => {
    const qTokens = tokens(f.q).filter((t) => !STOP.has(t) && t.length >= 2);
    let s = 0;
    for (const q of qTokens) if (msgTokens.some((m) => close(m, q) || (q.length >= 3 && m.startsWith(q)))) s++;
    if (s > best.s) best = { i, s };
  });
  return best.s >= 1 ? best.i : null;
}

/** Bangladeshi mobile number in any common format. Returns 01XXXXXXXXX or null. */
export function findPhone(text: string): string | null {
  const flat = normalize(text).replace(/[\s-]/g, "");
  const m = flat.match(/(?:\+?88)?(01[3-9]\d{8})/);
  return m ? m[1] : null;
}
