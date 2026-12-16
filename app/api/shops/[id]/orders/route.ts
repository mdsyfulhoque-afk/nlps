import { NextResponse } from "next/server";
import { checkOwner, getShop, listHandovers, listOrders, storageMode } from "@/lib/store";
import { DEMO_SHOPS } from "@/lib/demoShops";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const key = new URL(req.url).searchParams.get("key") || "";
  const isDemo = Boolean(DEMO_SHOPS[id]);
  if (!isDemo && !(await checkOwner(id, key))) {
    return NextResponse.json({ error: "Wrong owner key" }, { status: 403 });
  }
  const shop = await getShop(id);
  const [orders, handovers] = await Promise.all([listOrders(id), listHandovers(id)]);
  return NextResponse.json({ shop, orders, handovers, storage: storageMode() });
}
