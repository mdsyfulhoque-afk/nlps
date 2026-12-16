import type { Lang } from "../types";

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";

export function toAsciiDigits(s: string): string {
  return s.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
}

export function toBnDigits(s: string): string {
  return s.replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]);
}

/** Lowercase, Bangla digits to ASCII, punctuation to spaces. Keeps Bangla letters and marks. */
export function normalize(s: string): string {
  return toAsciiDigits(s)
    .toLowerCase()
    .replace(/[“”"'`’‘!?।,;:()\[\]{}<>*_~|\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function tokens(s: string): string[] {
  return normalize(s)
    .split(/[\s/.-]+/)
    .filter(Boolean);
}

const BANGLISH_MARKERS = new Set([
  "ki", "koto", "kto", "dam", "daam", "ache", "ase", "achhe", "nai", "nei", "bhai", "vai", "vaiya", "bhaiya",
  "apu", "apa", "ami", "apni", "amar", "apnar", "nibo", "nite", "chai", "lagbe", "kobe", "kal", "kalke", "aj",
  "ajke", "hobe", "hbe", "korbo", "kori", "kivabe", "kemne", "deben", "diben", "jabe", "dite", "ta", "ti",
  "kothay", "koi", "thik", "acha", "accha", "ha", "haa", "hya", "na", "naki", "ar", "r", "er", "e", "o",
  "plz", "pls", "jonno", "theke", "porshu", "lekha", "kemon", "khola", "bondho", "taka", "tk",
  "den", "din", "koren", "te", "hoy", "nen", "bolen", "bolun", "jai", "jay", "pabo", "paben", "dile", "nile",
  "kotodin", "thake", "chilo", "kore", "korte", "dekhi", "dekhan", "hoise", "hoyeche", "keno", "kar", "eta", "ota",
]);

const EN_MARKERS = new Set([
  "what", "how", "much", "price", "do", "you", "have", "is", "the", "please", "want", "order", "can", "i",
  "deliver", "delivery", "when", "where", "tomorrow", "today", "available", "my", "name", "address",
]);

/** Guess the customer's writing style. Bangla script wins; otherwise Banglish unless it reads as plain English. */
export function detectLang(text: string, previous: Lang): Lang {
  if (/[ঀ-৿]/.test(text)) return "bn";
  const t = tokens(text);
  if (t.length === 0) return previous;
  let bl = 0;
  let en = 0;
  for (const w of t) {
    if (BANGLISH_MARKERS.has(w)) bl++;
    if (EN_MARKERS.has(w)) en++;
  }
  if (bl > 0 && bl >= en) return "banglish";
  if (en >= 2 && bl === 0) return "en";
  // Too little to tell (a name, an area, one English word): keep the style we already had.
  return previous;
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

/** Two words are "close" when a typo or two separates them. Short words must match exactly. */
export function close(a: string, b: string): boolean {
  if (a === b) return true;
  const len = Math.max(a.length, b.length);
  if (Math.min(a.length, b.length) < 4) return false;
  const d = levenshtein(a, b);
  return len <= 6 ? d <= 1 : d <= 2;
}

/** True when any of the phrases occurs in the text (phrase match on normalized text, word-bounded for Latin). */
export function hasAny(text: string, phrases: string[]): boolean {
  const n = " " + normalize(text) + " ";
  return phrases.some((p) => {
    const q = normalize(p);
    if (!q) return false;
    if (/[ঀ-৿]/.test(q)) return n.includes(q);
    return n.includes(" " + q + " ");
  });
}

export function pick(lang: Lang, s: { bn: string; banglish: string; en: string }): string {
  return s[lang];
}

export function money(n: number, lang: Lang): string {
  const s = Math.round(n).toLocaleString("en-US");
  return lang === "bn" ? "৳" + toBnDigits(s) : "৳" + s;
}

export function num(n: number | string, lang: Lang): string {
  return lang === "bn" ? toBnDigits(String(n)) : String(n);
}

/** Pull every number out of a text (Bangla or ASCII digits, commas allowed). */
export function numbersIn(text: string): number[] {
  const m = toAsciiDigits(text).match(/\d[\d,]*(\.\d+)?/g) || [];
  return m.map((x) => Number(x.replace(/,/g, ""))).filter((x) => !Number.isNaN(x));
}
