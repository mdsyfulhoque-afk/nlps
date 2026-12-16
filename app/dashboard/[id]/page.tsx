import Link from "next/link";
import Dashboard from "./Dashboard";

export default async function DashboardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <>
      <div className="topbar">
        <Link className="logo" href="/">
          বিক্রি বন্ধু <small>dashboard</small>
        </Link>
        <span className="badge">TEST MODE</span>
      </div>
      <Dashboard shopId={id} />
    </>
  );
}
