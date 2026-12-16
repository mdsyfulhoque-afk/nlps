// Date helpers in Bangladesh time (UTC+6, no daylight saving).

const OFFSET_MS = 6 * 60 * 60 * 1000;

export function dhakaToday(now: Date): string {
  return ymd(new Date(now.getTime() + OFFSET_MS));
}

function ymd(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return ymd(d);
}

/** Earliest delivery date allowed for a lead time, counted from now in Dhaka. */
export function earliestDate(now: Date, leadHours: number): string {
  return ymd(new Date(now.getTime() + OFFSET_MS + leadHours * 3600 * 1000));
}

const MONTHS: Array<[number, string[]]> = [
  [1, ["jan", "january", "জানুয়ারি", "জানুয়ারী"]],
  [2, ["feb", "february", "ফেব্রুয়ারি", "ফেব্রুয়ারী"]],
  [3, ["mar", "march", "মার্চ"]],
  [4, ["apr", "april", "এপ্রিল"]],
  [5, ["may", "মে"]],
  [6, ["jun", "june", "জুন"]],
  [7, ["jul", "july", "জুলাই"]],
  [8, ["aug", "august", "আগস্ট", "অগাস্ট"]],
  [9, ["sep", "sept", "september", "সেপ্টেম্বর"]],
  [10, ["oct", "october", "অক্টোবর"]],
  [11, ["nov", "november", "নভেম্বর"]],
  [12, ["dec", "december", "ডিসেম্বর"]],
];

const WEEKDAYS: Array<[number, string[]]> = [
  [0, ["sunday", "sun", "robibar", "রবিবার", "রোববার"]],
  [1, ["monday", "mon", "sombar", "shombar", "সোমবার"]],
  [2, ["tuesday", "tue", "mongolbar", "মঙ্গলবার"]],
  [3, ["wednesday", "wed", "budhbar", "budhvar", "বুধবার"]],
  [4, ["thursday", "thu", "brihospotibar", "bishudbar", "বৃহস্পতিবার"]],
  [5, ["friday", "fri", "shukrobar", "sukrobar", "শুক্রবার"]],
  [6, ["saturday", "sat", "shonibar", "sonibar", "শনিবার"]],
];

/**
 * Read a date from free text: aj/kal/porshu, "25 dec", "dec 25", "25/12", "২৫ ডিসেম্বর", weekday names.
 * Text must already be normalized (lowercase, ASCII digits). Returns YYYY-MM-DD or null.
 */
export function parseDate(text: string, now: Date): string | null {
  const today = dhakaToday(now);
  const t = " " + text + " ";
  if (/ (porshu|porsu|day after tomorrow) |পরশু/.test(t)) return addDays(today, 2);
  if (/ (kal|kalke|kalk|tomorrow|tmrw|tomorow) |আগামীকাল|কালকে| কাল /.test(t)) return addDays(today, 1);
  if (/ (aj|ajke|aaj|aajke|today|ekhon|now) |আজ/.test(t)) return today;

  const [y, m] = today.split("-").map(Number);
  const build = (day: number, month: number): string | null => {
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    let year = y;
    let s = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    if (s < today) {
      year += 1;
      s = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
    const check = new Date(s + "T00:00:00Z");
    if (check.getUTCDate() !== day) return null;
    return s;
  };

  const slash = t.match(/ (\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))? /);
  if (slash) return build(Number(slash[1]), Number(slash[2]));

  for (const [month, names] of MONTHS) {
    for (const name of names) {
      const re1 = new RegExp(`(\\d{1,2})\\s*(?:th|st|nd|rd|e|তারিখ)?\\s*${name}(?![a-z])`);
      const re2 = new RegExp(`${name}\\s*(\\d{1,2})(?!\\d)`);
      const a = t.match(re1) || t.match(re2);
      if (a) return build(Number(a[1]), month);
    }
  }

  const tarikh = t.match(/ (\d{1,2})\s*(?:tarikh|তারিখ|date) /);
  if (tarikh) {
    const day = Number(tarikh[1]);
    const thisMonth = build(day, m);
    return thisMonth;
  }

  const todayDow = new Date(today + "T00:00:00Z").getUTCDay();
  for (const [dow, names] of WEEKDAYS) {
    if (names.some((n) => (/[ঀ-৿]/.test(n) ? t.includes(n) : t.includes(" " + n + " ")))) {
      let diff = (dow - todayDow + 7) % 7;
      if (diff === 0) diff = 7;
      return addDays(today, diff);
    }
  }
  return null;
}

const BN_MONTH_NAMES = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];
const EN_MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function prettyDate(dateStr: string, lang: "bn" | "banglish" | "en"): string {
  const [, mo, d] = dateStr.split("-").map(Number);
  if (lang === "bn") return `${String(d).replace(/[0-9]/g, (x) => "০১২৩৪৫৬৭৮৯"[Number(x)])} ${BN_MONTH_NAMES[mo - 1]}`;
  return `${d} ${EN_MONTH_NAMES[mo - 1]}`;
}
