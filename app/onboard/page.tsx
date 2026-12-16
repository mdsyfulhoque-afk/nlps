import Link from "next/link";
import OnboardForm from "./OnboardForm";

export default function OnboardPage() {
  return (
    <>
      <div className="topbar">
        <Link className="logo" href="/">
          বিক্রি বন্ধু <small>onboarding</small>
        </Link>
        <span className="badge">TEST MODE</span>
      </div>
      <main className="wrap">
        <h1>দোকান যোগ করুন</h1>
        <p className="hint">Product, দাম আর নিয়ম লিখুন। প্রায় ১৫ মিনিট লাগবে। (Enter your products, prices and policies. About 15 minutes.)</p>
        <OnboardForm />
      </main>
    </>
  );
}
