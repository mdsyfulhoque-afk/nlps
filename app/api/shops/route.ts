import { NextResponse } from "next/server";
import { cleanShop } from "@/lib/validate";
import { hashKey, makeShopId, newOwnerKey, saveShop, storageMode } from "@/lib/store";
import type { Shop } from "@/lib/types";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ errors: ["Invalid request"] }, { status: 400 });
  }
  const { shop, errors } = cleanShop(body);
  if (!shop) return NextResponse.json({ errors }, { status: 400 });
  const id = makeShopId(shop.name.match(/[a-z0-9]/i) ? shop.name : (body as { nameEn?: string }).nameEn || "shop");
  const ownerKey = newOwnerKey();
  const full: Shop = { ...shop, id, createdAt: new Date().toISOString() };
  await saveShop(full, hashKey(ownerKey));
  return NextResponse.json({ id, ownerKey, shop: full, storage: storageMode() });
}
