import { createHash, randomBytes } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { DEMO_SHOPS } from "./demoShops";
import type { Handover, Order, Shop } from "./types";

// Storage with three modes, picked automatically:
// 1. Upstash Redis (free tier) when KV_REST_API_URL + KV_REST_API_TOKEN (or UPSTASH_REDIS_REST_*) are set. Permanent.
// 2. A JSON file in .data/ when running on your own computer. Permanent on that computer.
// 3. Server memory on Vercel without Redis. Temporary: lost when Vercel restarts the function.

const REDIS_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "";
const REDIS_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";

export type StorageMode = "redis" | "file" | "memory";

export function storageMode(): StorageMode {
  if (REDIS_URL && REDIS_TOKEN) return "redis";
  if (!process.env.VERCEL) return "file";
  return "memory";
}

interface StoredShop {
  shop: Shop;
  ownerKeyHash: string;
}

async function redis<T>(command: (string | number)[]): Promise<T> {
  const res = await fetch(REDIS_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${REDIS_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(command),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Redis error ${res.status}`);
  const data = (await res.json()) as { result: T; error?: string };
  if (data.error) throw new Error(data.error);
  return data.result;
}

// ---- file / memory backends share one in-memory shape ----
interface LocalDb {
  shops: Record<string, StoredShop>;
  orders: Record<string, Order[]>;
  handovers: Record<string, Handover[]>;
}
const g = globalThis as unknown as { __bbDb?: LocalDb };
const FILE = path.join(process.cwd(), ".data", "store.json");

async function loadLocal(): Promise<LocalDb> {
  if (g.__bbDb) return g.__bbDb;
  let db: LocalDb = { shops: {}, orders: {}, handovers: {} };
  if (storageMode() === "file") {
    try {
      db = JSON.parse(await fs.readFile(FILE, "utf8")) as LocalDb;
    } catch {
      // first run: no file yet
    }
  }
  g.__bbDb = db;
  return db;
}

async function saveLocal(): Promise<void> {
  if (storageMode() !== "file" || !g.__bbDb) return;
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, JSON.stringify(g.__bbDb, null, 2));
}

export function hashKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

export function newOwnerKey(): string {
  return randomBytes(12).toString("base64url");
}

export function makeShopId(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 24);
  return `${slug || "shop"}-${randomBytes(3).toString("hex")}`;
}

export async function getShop(id: string): Promise<Shop | null> {
  if (DEMO_SHOPS[id]) return DEMO_SHOPS[id];
  const rec = await getStored(id);
  return rec ? rec.shop : null;
}

async function getStored(id: string): Promise<StoredShop | null> {
  if (storageMode() === "redis") {
    const raw = await redis<string | null>(["GET", `shop:${id}`]);
    return raw ? (JSON.parse(raw) as StoredShop) : null;
  }
  const db = await loadLocal();
  return db.shops[id] ?? null;
}

export async function saveShop(shop: Shop, ownerKeyHash: string): Promise<void> {
  const rec: StoredShop = { shop, ownerKeyHash };
  if (storageMode() === "redis") {
    await redis(["SET", `shop:${shop.id}`, JSON.stringify(rec)]);
    return;
  }
  const db = await loadLocal();
  db.shops[shop.id] = rec;
  await saveLocal();
}

export async function checkOwner(id: string, key: string): Promise<boolean> {
  if (!key) return false;
  const rec = await getStored(id);
  return Boolean(rec && rec.ownerKeyHash === hashKey(key));
}

async function pushItem<T>(kind: "orders" | "handovers", shopId: string, item: T): Promise<void> {
  if (storageMode() === "redis") {
    await redis(["LPUSH", `${kind}:${shopId}`, JSON.stringify(item)]);
    await redis(["LTRIM", `${kind}:${shopId}`, 0, 499]);
    return;
  }
  const db = await loadLocal();
  const list = ((db[kind][shopId] as T[] | undefined) ?? []) as T[];
  list.unshift(item);
  (db[kind] as Record<string, T[]>)[shopId] = list.slice(0, 500);
  await saveLocal();
}

async function listItems<T>(kind: "orders" | "handovers", shopId: string): Promise<T[]> {
  if (storageMode() === "redis") {
    const raw = await redis<string[]>(["LRANGE", `${kind}:${shopId}`, 0, 499]);
    return raw.map((r) => JSON.parse(r) as T);
  }
  const db = await loadLocal();
  return ((db[kind][shopId] as T[] | undefined) ?? []) as T[];
}

export const saveOrder = (o: Order) => pushItem("orders", o.shopId, o);
export const saveHandover = (h: Handover) => pushItem("handovers", h.shopId, h);
export const listOrders = (shopId: string) => listItems<Order>("orders", shopId);
export const listHandovers = (shopId: string) => listItems<Handover>("handovers", shopId);
