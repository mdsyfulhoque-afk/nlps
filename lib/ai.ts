import Anthropic from "@anthropic-ai/sdk";
import type { HistoryItem, Lang, Shop } from "./types";
import { allowedNumbers } from "./engine/agent";
import { numbersIn } from "./engine/text";

// Optional Claude layer. It runs only when ANTHROPIC_API_KEY is set, and only for messages
// the rule engine could not answer. Orders, prices and totals never come from here.
// Every number in an AI answer must already exist in the shop's data, or the answer is thrown away.

const MODEL = process.env.AGENT_MODEL || "claude-haiku-5-5";
const DAILY_LIMIT = Number(process.env.DAILY_AI_LIMIT || 500);

let counterDay = "";
let counter = 0;

export function aiEnabled(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

function underLimit(): boolean {
  const day = new Date().toISOString().slice(0, 10);
  if (day !== counterDay) {
    counterDay = day;
    counter = 0;
  }
  if (counter >= DAILY_LIMIT) return false;
  counter++;
  return true;
}

function shopFacts(shop: Shop): string {
  const products = shop.products
    .filter((p) => p.available)
    .map((p) => `- ${p.name} (${p.aliases}): ${p.variants.map((v) => `${v.label} = ${v.price} BDT`).join("; ")}. Order ${p.leadHours} hours ahead.${p.flavours ? " Flavours: " + p.flavours + "." : ""}${p.note ? " " + p.note : ""}`)
    .join("\n");
  const zones = shop.zones.map((z) => `- ${z.area}: ${z.charge} BDT`).join("\n");
  const faqs = shop.faqs.map((f) => `Q: ${f.q}\nA: ${f.a}`).join("\n");
  return [
    `Shop: ${shop.name}. Owner: ${shop.ownerName}. Address: ${shop.address}. Hours: ${shop.hours}.`,
    `About: ${shop.about}`,
    `Products and prices:\n${products}`,
    `Delivery zones and charges:\n${zones}`,
    shop.pickup ? `Pickup from shop is free: ${shop.pickupAddress}` : "No pickup.",
    `Advance payment: ${shop.advancePercent}%. Payment methods: ${shop.paymentMethods.join(", ")}.`,
    `Cancellation policy: ${shop.cancellationPolicy}`,
    `Custom/special request policy: ${shop.customPolicy}`,
    `FAQ:\n${faqs}`,
  ].join("\n\n");
}

const STYLE: Record<Lang, string> = {
  bn: "Reply in Bangla script, polite (use আপনি).",
  banglish: "Reply in Banglish (Bangla written in English letters), polite (use apni).",
  en: "Reply in simple English.",
};

function systemPrompt(shop: Shop, lang: Lang): string {
  return `You are the AI sales assistant of a small Bangladeshi home business, chatting with a customer on the shop's website. This is a test-mode pilot.

Rules:
- Talk only about this shop, its products, delivery, payment and policies. If asked about anything else, politely bring the chat back to the shop.
- Use only the facts below. Never invent a price, charge, discount, date, phone number or policy. If the facts do not answer the question, say you will ask ${shop.ownerName} and end your reply with the exact tag [HANDOVER].
- Do not take orders yourself. If the customer wants to order, tell them to type "order korbo" (Banglish) or "অর্ডার করবো" (Bangla).
- Keep replies short: at most 3 sentences. No markdown headings.
- ${STYLE[lang]}

Shop facts:
${shopFacts(shop)}`;
}

export interface AiAnswer {
  text: string;
  handover: boolean;
}

/** Ask Claude for an answer to a free-form question. Returns null if disabled, over limit, failed, or unsafe. */
export async function aiAnswer(shop: Shop, lang: Lang, history: HistoryItem[], message: string): Promise<AiAnswer | null> {
  if (!aiEnabled() || !underLimit()) return null;
  const client = new Anthropic();
  const messages: Anthropic.MessageParam[] = [];
  for (const h of history.slice(-8)) {
    const role = h.role === "user" ? "user" : "assistant";
    const last = messages[messages.length - 1];
    if (last && last.role === role) last.content = `${last.content as string}\n${h.text}`;
    else messages.push({ role, content: h.text.slice(0, 1000) });
  }
  while (messages.length && messages[0].role !== "user") messages.shift();
  const last = messages[messages.length - 1];
  if (last && last.role === "user") last.content = `${last.content as string}\n${message}`;
  else messages.push({ role: "user", content: message });

  try {
    const res = await client.messages.create(
      {
        model: MODEL,
        max_tokens: 1024,
        output_config: { effort: "low" },
        system: [{ type: "text", text: systemPrompt(shop, lang), cache_control: { type: "ephemeral" } }],
        messages,
      },
      { timeout: 20_000 },
    );
    if (res.stop_reason === "refusal") return null;
    const text = res.content
      .map((b) => (b.type === "text" ? b.text : ""))
      .join("")
      .trim();
    if (!text) return null;
    const handover = text.includes("[HANDOVER]");
    const clean = text.replace("[HANDOVER]", "").trim();
    // Number guard: every number must come from the shop's data or the customer's own message.
    const allowed = allowedNumbers(shop);
    for (const n of numbersIn(message)) allowed.add(n);
    for (const n of numbersIn(clean)) {
      if (!allowed.has(n)) return null;
    }
    return { text: clean, handover };
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) console.warn("AI rate limited");
    else if (err instanceof Anthropic.APIError) console.warn("AI error", err.status);
    else console.warn("AI call failed");
    return null;
  }
}
