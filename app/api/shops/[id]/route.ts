import { NextResponse } from "next/server";
import { cleanShop } from "@/lib/validate";
import { checkOwner, getShop, hashKey, saveShop, storageMode } from "@/lib/store";
import { DEMO_SHOPS } from "@/lib/demoShops";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const shop = await getShop(id);
  if (!shop) return NextResponse.json({ error: "not found", storage: storageMode() }, { status: 404 });
  return NextResponse.json({ shop, demo: Boolean(DEMO_SHOPS[id]), storage: storageMode() });
}

export async function PUT(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  if (DEMO_SHOPS[id]) return NextResponse.json({ errors: ["Demo shops cannot be edited."] }, { status: 403 });
  const key = new URL(req.url).searchParams.get("key") || "";
  if (!(await checkOwner(id, key))) return NextResponse.json({ errors: ["Wrong owner key."] }, { status: 403 });
  const existing = await getShop(id);
  const { shop, errors } = cleanShop(await req.json().catch(() => null));
  if (!shop || !existing) return NextResponse.json({ errors }, { status: 400 });
  const full = { ...shop, id, createdAt: existing.createdAt };
  await saveShop(full, hashKey(key));
  return NextResponse.json({ id, shop: full, storage: storageMode() });
}
