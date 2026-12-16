import Link from "next/link";

export default function Home() {
  return (
    <>
      <div className="topbar">
        <Link className="logo" href="/">
          বিক্রি বন্ধু <small>Bikri Bondhu · pilot</small>
        </Link>
        <span className="badge">TEST MODE</span>
      </div>
      <main className="wrap">
        <section className="hero">
          <h1>আপনার দোকানের জন্য Bangla-Banglish sales agent</h1>
          <p>
            দোকানের product, দাম আর নিয়ম একবার লিখে দিন। তারপর agent আপনার website-এ customer-এর প্রশ্নের উত্তর দেবে, দাম বলবে,
            delivery charge হিসাব করবে আর অর্ডার নিয়ে রাখবে, রাত ২টাতেও।
          </p>
          <div className="row" style={{ marginTop: 18 }}>
            <Link className="btn" href="/onboard">দোকান যোগ করুন · Add your shop</Link>
            <Link className="btn ghost" href="/try/demo-cake">Cake shop demo</Link>
            <Link className="btn ghost" href="/try/demo-food">Home food demo</Link>
          </div>
        </section>

        <div className="card">
          <h2>কীভাবে কাজ করে</h2>
          <ol className="steps">
            <li><b>Form পূরণ (১৫ মিনিট):</b> product, size, দাম, delivery এলাকা ও charge, অগ্রিম কত %, সাধারণ প্রশ্নের উত্তর।</li>
            <li><b>Test chat:</b> নিজে বা পরিচিত কাউকে দিয়ে চ্যাট করে দেখুন agent ঠিক বলছে কিনা।</li>
            <li><b>Website-এ বসান:</b> এক লাইনের code কপি করে আপনার website-এ দিন। Chat bubble চলে আসবে।</li>
            <li><b>Dashboard:</b> কোন অর্ডার এলো, কে মানুষের সাথে কথা বলতে চাইলো, সব এক জায়গায়।</li>
          </ol>
        </div>

        <div className="grid2">
          <div className="card">
            <h3>দাম কখনো ভুল বলে না</h3>
            <p>সব দাম, charge আর মোট টাকা আপনার form থেকে হিসাব হয়। AI নিজে থেকে কোনো সংখ্যা বানায় না।</p>
          </div>
          <div className="card">
            <h3>দরকার হলে আপনার কাছে পাঠায়</h3>
            <p>অভিযোগ, refund, বড় অর্ডার, বা customer মানুষ চাইলে agent থেমে আপনার WhatsApp link দেয় আর dashboard-এ জানায়।</p>
          </div>
        </div>

        <p className="hint">
          এটা pilot, test mode-এ চলছে: কোনো আসল WhatsApp, Messenger বা payment যুক্ত নেই। Customer-কে প্রথম বার্তাতেই জানানো হয় যে সে AI-এর সাথে কথা বলছে।
        </p>
      </main>
    </>
  );
}
