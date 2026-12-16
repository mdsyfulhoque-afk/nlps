export type ShopType = "cake" | "homefood";

export interface Variant {
  label: string; // e.g. "1 pound", "Half kg", "1 plate"
  price: number; // BDT
}

export interface Product {
  id: string;
  name: string; // main name, Bangla or English
  aliases: string; // comma separated other spellings: "chocolate cake, choco cake, চকলেট"
  category: string;
  variants: Variant[];
  leadHours: number; // how many hours before delivery an order must come in
  flavours: string; // comma separated, optional
  note: string; // short description
  available: boolean;
}

export interface DeliveryZone {
  area: string; // "Dhanmondi, ধানমন্ডি"
  charge: number;
}

export interface FAQ {
  q: string;
  a: string;
}

export interface Shop {
  id: string;
  type: ShopType;
  name: string;
  ownerName: string;
  whatsapp: string; // owner's number for human handover, 01XXXXXXXXX
  address: string;
  hours: string; // "সকাল ১০টা থেকে রাত ৯টা"
  about: string;
  products: Product[];
  zones: DeliveryZone[];
  pickup: boolean;
  pickupAddress: string;
  advancePercent: number; // 0 to 100
  paymentMethods: string[]; // "bKash", "Nagad", "Cash on delivery"
  cancellationPolicy: string;
  customPolicy: string; // custom design / special request policy
  faqs: FAQ[];
  handoverAbove: number; // orders above this total go to the owner
  createdAt: string;
}

export type Lang = "bn" | "banglish" | "en";

export type Stage =
  | "idle"
  | "product"
  | "variant"
  | "date"
  | "note"
  | "area"
  | "contact"
  | "address"
  | "confirm";

export interface DraftOrder {
  productId?: string;
  variantIdx?: number;
  qty?: number;
  date?: string; // YYYY-MM-DD, Dhaka time
  note?: string;
  fulfil?: "delivery" | "pickup";
  zoneIdx?: number;
  name?: string;
  phone?: string;
  address?: string;
}

export interface ChatState {
  lang: Lang;
  stage: Stage;
  order: DraftOrder;
  greeted: boolean;
  lastProductId?: string; // the product we last talked about, so "2 pound ta nibo" works
  misses: number; // how many times in a row we did not understand
}

export interface Order {
  id: string;
  shopId: string;
  createdAt: string;
  productName: string;
  variantLabel: string;
  unitPrice: number;
  qty: number;
  date: string;
  note: string;
  fulfil: "delivery" | "pickup";
  area: string;
  deliveryCharge: number;
  total: number;
  advance: number;
  name: string;
  phone: string;
  address: string;
  status: "test-confirmed";
  paymentStatus: "advance-pending-test";
}

export interface Handover {
  id: string;
  shopId: string;
  createdAt: string;
  reason: string;
  lastMessage: string;
}

export type AgentEvent =
  | { type: "order"; order: Order }
  | { type: "handover"; handover: Handover };

export interface AgentReply {
  reply: string;
  state: ChatState;
  quickReplies: string[];
  events: AgentEvent[];
  intent: string;
  source: "rules" | "ai";
}

export interface HistoryItem {
  role: "user" | "agent";
  text: string;
}
