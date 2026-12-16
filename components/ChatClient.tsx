"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AgentEvent, ChatState, HistoryItem, Shop } from "@/lib/types";

interface Msg {
  role: "user" | "agent";
  text: string;
  source?: "rules" | "ai";
}

const initial: ChatState = { lang: "bn", stage: "idle", order: {}, greeted: false, misses: 0 };

function Linkified({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s]+)/g);
  return (
    <>
      {parts.map((p, i) =>
        /^https?:\/\//.test(p) ? (
          <a key={i} href={p} target="_blank" rel="noopener noreferrer">
            {p}
          </a>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}

export default function ChatClient({ shopId, embed }: { shopId: string; embed: boolean }) {
  const [shop, setShop] = useState<Shop | null>(null);
  const [localShop, setLocalShop] = useState<unknown>(null); // copy from this browser when server lost it
  const [error, setError] = useState("");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [state, setState] = useState<ChatState>(initial);
  const [quick, setQuick] = useState<string[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  const send = useCallback(
    async (text: string, opts?: { silent?: boolean; shopOverride?: unknown; stateOverride?: ChatState }) => {
      if (!text.trim()) return;
      const history: HistoryItem[] = msgs.slice(-8).map((m) => ({ role: m.role, text: m.text }));
      if (!opts?.silent) setMsgs((m) => [...m, { role: "user", text }]);
      setBusy(true);
      setQuick([]);
      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            shopId,
            shop: opts?.shopOverride ?? localShop ?? undefined,
            message: text,
            state: opts?.stateOverride ?? state,
            history,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "error");
        setMsgs((m) => [...m, { role: "agent", text: data.reply, source: data.source }]);
        setState(data.state);
        setQuick(data.quickReplies || []);
        if (!data.stored && Array.isArray(data.events)) {
          // No permanent storage on the server: keep orders in this browser so the dashboard can show them.
          for (const ev of data.events as AgentEvent[]) {
            const k = ev.type === "order" ? `bb_orders_${shopId}` : `bb_handovers_${shopId}`;
            const list = JSON.parse(localStorage.getItem(k) || "[]");
            list.unshift(ev.type === "order" ? ev.order : ev.handover);
            localStorage.setItem(k, JSON.stringify(list.slice(0, 200)));
          }
        }
      } catch {
        setMsgs((m) => [...m, { role: "agent", text: "দুঃখিত, connection-এ সমস্যা হয়েছে। আবার চেষ্টা করুন। (Connection problem, please try again.)" }]);
      } finally {
        setBusy(false);
      }
    },
    [msgs, shopId, localShop, state],
  );

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      const res = await fetch(`/api/shops/${encodeURIComponent(shopId)}`);
      if (res.ok) {
        const data = await res.json();
        setShop(data.shop);
        send("__start__", { silent: true, stateOverride: initial });
        return;
      }
      const saved = typeof window !== "undefined" ? localStorage.getItem(`bb_shop_${shopId}`) : null;
      if (saved) {
        const parsed = JSON.parse(saved);
        setLocalShop(parsed);
        setShop(parsed as Shop);
        send("__start__", { silent: true, shopOverride: parsed, stateOverride: initial });
        return;
      }
      setError("দোকানটা পাওয়া যায়নি। (Shop not found.)");
    })();
  }, [shopId, send]);

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight, behavior: "smooth" });
  }, [msgs, busy]);

  const reset = () => {
    setMsgs([]);
    setState(initial);
    send("__start__", { silent: true, stateOverride: initial });
  };

  const close = () => window.parent?.postMessage({ type: "bb-close" }, "*");

  if (error) return <div className="wrap"><div className="error">{error}</div></div>;

  return (
    <div className="chat" style={embed ? undefined : { maxWidth: 520, margin: "0 auto", borderLeft: "1px solid var(--line)", borderRight: "1px solid var(--line)" }}>
      <div className="chat-head">
        <div>
          <b>{shop?.name ?? "…"}</b>
          <span>AI সহকারী · সাধারণত সাথে সাথে উত্তর দেয়</span>
        </div>
        <div className="row">
          <button className="btn small ghost" onClick={reset} title="নতুন চ্যাট">↺</button>
          {embed && (
            <button className="btn small ghost" onClick={close} aria-label="Close">✕</button>
          )}
        </div>
      </div>
      <div className="testbar">TEST MODE · কোনো টাকা পাঠাবেন না · No real payments</div>
      <div className="chat-body" ref={bodyRef}>
        {msgs.map((m, i) => (
          <div key={i} className={`msg ${m.role}`}>
            <Linkified text={m.text} />
            {m.role === "agent" && m.source === "ai" && <span className="src">AI উত্তর, দোকানের তথ্য থেকে</span>}
          </div>
        ))}
        {busy && <div className="typing">লিখছে…</div>}
      </div>
      {quick.length > 0 && (
        <div className="quick">
          {quick.map((q) => (
            <button key={q} onClick={() => send(q)} disabled={busy}>
              {q}
            </button>
          ))}
        </div>
      )}
      <form
        className="chat-input"
        onSubmit={(e) => {
          e.preventDefault();
          const t = input;
          setInput("");
          send(t);
        }}
      >
        <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="এখানে লিখুন… (Bangla / Banglish / English)" maxLength={500} aria-label="Message" />
        <button className="btn" disabled={busy || !input.trim()}>পাঠান</button>
      </form>
    </div>
  );
}
