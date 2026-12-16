# Deploy guide · ধাপে ধাপে

প্রতিটা ধাপ আলাদা। একটা শেষ করে পরেরটায় যান। কোনো ধাপেই টাকা লাগে না।

## ধাপ ১: Vercel-এ website চালু করা (Put the website on Vercel)

1. https://vercel.com/new খুলুন, আপনার Vercel account দিয়ে login করুন।
2. **Import Git Repository**-তে `nlps` repo-টা খুঁজে **Import** চাপুন। না দেখালে **Adjust GitHub App Permissions** চেপে `nlps`-কে access দিন।
3. Framework নিজে থেকে **Next.js** দেখাবে। কিছু বদলাবেন না। **Deploy** চাপুন।
4. ২-৩ মিনিট পর একটা link পাবেন, যেমন `https://nlps-xxxx.vercel.app`। খুলে দেখুন, তারপর `/try/demo-cake` যোগ করে chat bubble-এ চ্যাট করে দেখুন।

এই অবস্থায় সব কাজ করে, কিন্তু নতুন দোকানের তথ্য কিছুক্ষণ পর মুছে যেতে পারে। স্থায়ী করতে ধাপ ২।

## ধাপ ২: স্থায়ী storage যোগ করা (Add free permanent storage)

1. Vercel-এ project খুলুন → উপরে **Storage** tab।
2. **Create Database** → **Upstash** → **Upstash for Redis** বেছে নিন।
3. Plan: **Free**। Region: Singapore (বাংলাদেশের সবচেয়ে কাছে)। নাম যা খুশি।
4. **Connect to project** চাপলে Vercel নিজে environment variable বসিয়ে দেবে। **Settings → Environment Variables**-এ `KV_REST_API_URL` আর `KV_REST_API_TOKEN` (অথবা `UPSTASH_REDIS_REST_URL` আর `UPSTASH_REDIS_REST_TOKEN`) আছে কিনা দেখুন। App দুটো নামই চেনে।
5. **Deployments** tab → সবার উপরের deployment-এর **⋯** → **Redeploy**।

এরপর `/onboard`-এ একটা দোকান যোগ করুন। warning না দেখালে storage কাজ করছে।

## ধাপ ৩ (ঐচ্ছিক): Claude দিয়ে আরো স্মার্ট উত্তর (Optional: smarter free-form answers)

এটা ছাড়াই agent দাম, অর্ডার, delivery সব পারে। এটা শুধু অপ্রত্যাশিত প্রশ্নের জন্য।

1. https://console.anthropic.com → **API Keys** → **Create Key**। (Claude.ai subscription আলাদা, এখানে আলাদা billing লাগে।)
2. Vercel project → **Settings** → **Environment Variables** → নাম `ANTHROPIC_API_KEY`, value আপনার key → **Save**।
3. আবার **Redeploy**।

খরচ: `claude-haiku-5-5` model-এ প্রতি ১০ লাখ input token $0.10 আর output token $0.50। একটা ছোট প্রশ্ন-উত্তর এক পয়সারও অনেক কম। `DAILY_AI_LIMIT` (default 500) দিনের সর্বোচ্চ সীমা।

## ধাপ ৪: দোকানের website-এ বসানো (Put it on a shop's website)

`/onboard` শেষে যে এক লাইনের code দেখায়, সেটা দোকানের website-এর `</body>`-এর আগে বসান:

```html
<script src="https://YOUR-APP.vercel.app/widget.js" data-shop="SHOP-ID" async></script>
```

ঐচ্ছিক: `data-color="#0a7"` দিয়ে bubble-এর রং, `data-label="Order korun"` দিয়ে লেখা বদলানো যায়।

## Railway?

এই pilot-এ সবসময় চালু থাকা কোনো server লাগে না, তাই Railway দরকার নেই। WhatsApp/Messenger যুক্ত করার সময় (Phase 1) লাগতে পারে।
