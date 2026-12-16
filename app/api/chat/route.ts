import { NextResponse } from "next/server";
import { respond, initialState } from "@/lib/engine/agent";
import { aiAnswer } from "@/lib/ai";
import { getShop, saveHandover, saveOrder } from "@/lib/store";
import { cleanShop } from "@/lib/validate";
import type { AgentReply, ChatState, HistoryItem, Shop } from "@/lib/types";

interface Body {
  shopId?: string;
  shop?: unknown; // fallback copy from the owner's browser when the server has no permanent storage
  message?: string;
  state?: ChatState;
  history?: HistoryItem[];
}

function safeState(s: unknown): ChatState {
  const base = initialState();
  if (!s || typeof s !== "object") return base;
  const x = s as Partial<ChatState>;
  return {
    lang: x.lang === "en" || x.lang === "banglish" || x.lang === "bn" ? x.lang : base.lang,
    stage: typeof x.stage === "string" ? x.stage : "idle",
    order: x.order && typeof x.order === "object" ? x.order : {},
    greeted: Boolean(x.greeted),
    lastProductId: typeof x.lastProductId === "string" ? x.lastProductId : undefined,
    misses: Number(x.misses) || 0,
  };
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Body;
  const message = typeof body.message === "string" ? body.message.slice(0, 500) : "";
  if (!message.trim()) return NextResponse.json({ error: "empty message" }, { status: 400 });

  let shop: Shop | null = body.shopId ? await getShop(body.shopId) : null;
  let stored = Boolean(shop);
  if (!shop && body.shop && body.shopId) {
    const cleaned = cleanShop(body.shop);
    if (cleaned.shop) {
      shop = { ...cleaned.shop, id: body.shopId, createdAt: new Date().toISOString() };
      stored = false;
    }
  }
  if (!shop) return NextResponse.json({ error: "shop not found" }, { status: 404 });

  const state = safeState(body.state);
  const history = Array.isArray(body.history) ? body.history.slice(-8) : [];
  let result: AgentReply = respond(shop, state, message);

  if ("unknown" in result && (result as { unknown?: boolean }).unknown) {
    const ai = await aiAnswer(shop, result.state.lang, history, message);
    if (ai) {
      result = { ...result, reply: ai.text, intent: "ai-answer", source: "ai" };
      result.state.misses = 0;
      if (ai.handover) {
        result.events.push({
          type: "handover",
          handover: {
            id: `hdv_${Date.now().toString(36)}`,
            shopId: shop.id,
            createdAt: new Date().toISOString(),
            reason: "AI could not answer from shop facts",
            lastMessage: message,
          },
        });
      }
    }
  }

  if (stored) {
    for (const ev of result.events) {
      try {
        if (ev.type === "order") await saveOrder(ev.order);
        else await saveHandover(ev.handover);
      } catch (e) {
        console.warn("could not save event", e instanceof Error ? e.message : e);
      }
    }
  }

  const { reply, state: nextState, quickReplies, events, intent, source } = result;
  return NextResponse.json({ reply, state: nextState, quickReplies, events, intent, source, stored });
}
