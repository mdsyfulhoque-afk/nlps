# বিক্রি বন্ধু · Bikri Bondhu (pilot)

Bangla, Banglish আর English-এ কথা বলা sales ও support agent, cake আর home food দোকানের জন্য। দোকান একটা form-এ তার product, দাম আর নিয়ম লেখে, আর একটা chat agent তার website-এ বসে দাম বলে, delivery charge হিসাব করে, অর্ডার নেয়, আর দরকার হলে মালিকের কাছে পাঠায়।

A Bangla/Banglish/English sales agent for cake and home-food shops. The shop fills in one form (products, prices, policies) and gets a chat widget for its website. **This is the pilot, in test mode**: no real WhatsApp, Messenger or payment is connected.

## কী কী আছে (What's inside)

| Page | কী করে |
|---|---|
| `/` | পরিচিতি পাতা (landing) |
| `/onboard` | দোকানের form: product, size, দাম, delivery এলাকা, অগ্রিম %, payment, নিয়ম, FAQ |
| `/try/<shop-id>` | নমুনা website, chat bubble সহ, customer যা দেখবে ঠিক তাই |
| `/chat/<shop-id>` | শুধু chat (widget এটাই iframe-এ খোলে) |
| `/dashboard/<shop-id>?key=…` | মালিকের dashboard: test অর্ডার আর মানুষের কাছে পাঠানো চ্যাট |
| `/widget.js` | যেকোনো website-এ এক লাইনে chat bubble বসানোর script |

দুটো demo দোকান সবসময় থাকে: `/try/demo-cake` আর `/try/demo-food`।

## Agent কীভাবে উত্তর দেয় (How answers are made)

1. **Rule engine** (`lib/engine/`): Bangla, Banglish (ভুল বানানসহ) আর English বোঝে। দাম, menu, delivery charge, payment, খোলার সময়, ঠিকানা, FAQ, আর পুরো অর্ডার নেওয়া (item → size → তারিখ → কেকের লেখা → এলাকা/pickup → নাম-নম্বর → ঠিকানা → সারাংশ → "হ্যাঁ")। **সব দাম আর মোট টাকা দোকানের form থেকে হিসাব হয়**, AI থেকে না।
2. **Claude (optional)** (`lib/ai.ts`): rule engine যে প্রশ্ন বোঝে না, শুধু সেগুলো Claude-কে যায়, দোকানের তথ্যসহ। উত্তরে এমন কোনো সংখ্যা থাকলে যা দোকানের তথ্যে নেই, উত্তরটা বাদ দিয়ে নিরাপদ উত্তর দেওয়া হয়। `ANTHROPIC_API_KEY` না দিলে এই অংশ বন্ধ থাকে, বাকি সব চলে।
3. **Handover**: customer "মানুষ"/"manush" লিখলে, অভিযোগ বা refund চাইলে, বড় অর্ডার হলে, বা agent ৩ বার না বুঝলে, মালিকের WhatsApp link দেয় আর dashboard-এ দেখায়।
4. প্রথম বার্তাতেই customer-কে জানানো হয় যে এটা AI সহকারী আর চ্যাট সংরক্ষণ হয়।

## Storage

| অবস্থা | কোথায় জমা হয় |
|---|---|
| Vercel-এ, Upstash Redis যুক্ত | Upstash Redis (free tier), স্থায়ী |
| নিজের computer-এ `npm run dev` | `.data/store.json`, স্থায়ী |
| Vercel-এ, Redis ছাড়া | Server memory, অস্থায়ী (owner-এর browser-এ একটা কপি থাকে) |

## নিজের computer-এ চালানো (Run locally)

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # agent-এর ১৬টা পরীক্ষা
```

## Deploy

ধাপে ধাপে নির্দেশনা: [DEPLOY.md](DEPLOY.md)। Railway লাগে না: এই pilot-এ সব কিছু Vercel-এর free plan-এ চলে।

## Settings (environment variables), সবগুলো ঐচ্ছিক

| Name | কী জন্য |
|---|---|
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Upstash Redis (Vercel নিজে বসিয়ে দেয়) |
| `ANTHROPIC_API_KEY` | Claude দিয়ে খোলা প্রশ্নের উত্তর |
| `AGENT_MODEL` | Default `claude-haiku-5-5` (সবচেয়ে সস্তা Claude model) |
| `DAILY_AI_LIMIT` | প্রতিদিন সর্বোচ্চ কতবার Claude ডাকা হবে, default 500 |

## যা এখনো নেই (Not in this pilot)

WhatsApp ও Messenger সংযোগ, আসল bKash/Nagad payment, মালিকের phone-এ WhatsApp alert, PostForge dashboard-এর সাথে যুক্ত করা, fashion ও coaching template। এগুলো plan-এর Phase 1-এ।
