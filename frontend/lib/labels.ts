import type { Allergen, OrderStatus, OrderType, PaymentStatus } from "@/types";

/** [English, Amharic, Afaan Oromoo] tuple for t(...label). */
export type LocalizedLabel = readonly [string, string, string];

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, LocalizedLabel> = {
  UNPAID: ["Unpaid", "አልተከፈለም", "Hin Kaffalamne"],
  SUBMITTED: ["Submitted", "ተቀብሏል", "Dhiyaateera"],
  VERIFYING: ["Verifying", "በማረጋገጥ ላይ", "Mirkanaa'aa Jira"],
  NEEDS_REVIEW: ["Needs review", "መመርመር ይፈልጋል", "Gamaggama Barbaada"],
  NEEDS_PROOF: [
    "New proof needed",
    "አዲስ ማስረጃ ያስፈልጋል",
    "Ragaa haaraa barbaachisa",
  ],
  PAID: ["Paid", "ተከፍሏል", "Kaffalameera"],
  FAILED: ["Failed", "አልተሳካም", "Mirkanaa'uu Hin Dandeenye"],
  REFUNDED: ["Refunded", "ተመላሽ ሆኗል", "Deebi'eera"],
};

export const ORDER_STATUS_LABELS: Record<OrderStatus, LocalizedLabel> = {
  AWAITING_PAYMENT: [
    "Awaiting Payment",
    "ክፍያ በመጠበቅ ላይ",
    "Kaffaltii Eegaa Jira",
  ],
  PAID: ["Paid", "ተከፍሏል", "Kaffalameera"],
  PREPARING: ["Preparing", "በዝግጅት ላይ", "Qophaa'aa Jira"],
  READY: ["Ready", "ዝግጁ", "Qophaa'eera"],
  OUT_FOR_DELIVERY: [
    "Out for Delivery",
    "በማድረስ ላይ",
    "Gara Keessanii Deemaa Jira",
  ],
  COMPLETED: ["Completed", "ተጠናቅቋል", "Xumurameera"],
  CANCELLED: ["Cancelled", "ተሰርዟል", "Haqameera"],
  EXPIRED: ["Expired", "ጊዜው አልፏል", "Yeroon Dabreera"],
};

export const ORDER_TYPE_LABELS: Record<OrderType, LocalizedLabel> = {
  DINE_IN: ["Dine-in", "በቦታው", "Asitti Nyaachuu"],
  PICKUP: ["Pickup", "መውሰድ", "Fudhachuu"],
  DELIVERY: ["Delivery", "ማድረስ", "Geessuu"],
};

export const DAY_NAME_LABELS: readonly LocalizedLabel[] = [
  ["Sunday", "እሁድ", "Dilbata"],
  ["Monday", "ሰኞ", "Wiixata"],
  ["Tuesday", "ማክሰኞ", "Qibxata"],
  ["Wednesday", "ረቡዕ", "Roobii"],
  ["Thursday", "ሐሙስ", "Kamiisa"],
  ["Friday", "ዓርብ", "Jimaata"],
  ["Saturday", "ቅዳሜ", "Sanbata"],
];

export const USER_ROLE_LABELS: Record<string, LocalizedLabel> = {
  OWNER: ["Owner", "ባለቤት", "Abbaa Qabeenyaa"],
  ADMIN: ["Admin", "አስተዳዳሪ", "Bulchaa"],
};

export const PAYMENT_METHOD_LABELS: Record<string, LocalizedLabel> = {
  TELEBIRR: ["Telebirr", "ቴሌብር", "Telebirr"],
  CBE: ["CBE", "የኢትዮጵያ ንግድ ባንክ", "Baankii Daldalaa Itoophiyaa"],
  MPESA: ["M-Pesa", "ኤም-ፔሳ", "M-Pesaa"],
  CASH: ["Cash", "ጥሬ ገንዘብ", "Maallaqa Harkaa"],
  CBEBIRR: ["CBE Birr", "ሲቢኢ ብር", "CBE Birr"],
  BOA: ["Bank of Abyssinia", "የአቢሲኒያ ባንክ", "Baankii Abisiiniyaa"],
  DASHEN: ["Dashen Bank", "ዳሽን ባንክ", "Baankii Daashan"],
  AWASH: ["Awash Bank", "አዋሽ ባንክ", "Baankii Awaash"],
  SIINQEE: ["Siinqee Bank", "ሲንቄ ባንክ", "Baankii Siinqee"],
  KAAFIEBIRR: ["Kaafi Birr", "ካፊ ብር", "Kaafi Birr"],
  COOPAYEBIRR: ["Coopay Birr", "ኩፔይ ብር", "Coopay Birr"],
  UNKNOWN: ["Unknown", "ያልታወቀ", "Hin Beekamu"],
  OTHER: ["Other", "ሌላ", "Kan Biroo"],
};

export const NOTIFICATION_TYPE_LABELS: Record<string, LocalizedLabel> = {
  ORDER_PAID: ["Order paid", "ትዕዛዝ ተከፍሏል", "Ajajni Kaffalameera"],
  PAYMENT_NEEDS_REVIEW: [
    "Payment needs review",
    "ክፍያ መመርመር ይፈልጋል",
    "Kaffaltiin Gamaggama Barbaada",
  ],
  PAYMENT_FAILED: ["Payment failed", "ክፍያ አልተሳካም", "Kaffaltiin Hin Milkoofne"],
  ORDER_PREPARING: ["Preparing", "በዝግጅት ላይ", "Qophaa'aa Jira"],
  ORDER_READY: ["Order ready", "ትዕዛዝ ዝግጁ ነው", "Ajajni Qophaa'eera"],
  ORDER_OUT_FOR_DELIVERY: [
    "Out for delivery",
    "በማድረስ ላይ",
    "Gara Keessanii Deemaa Jira",
  ],
  ORDER_DELIVERED: ["Delivered", "ተደርሷል", "Ga'eera"],
  ORDER_CANCEL_REQUESTED: [
    "Cancellation requested",
    "ስረዛ ተጠይቋል",
    "Haquun Gaafatameera",
  ],
  ORDER_CANCELLED: ["Order cancelled", "ትዕዛዝ ተሰርዟል", "Ajajni Haqameera"],
  DAILY_SUMMARY: ["Daily summary", "የቀን ማጠቃለያ", "Cuunfaa Guyyaa"],
  SYSTEM: ["System", "ሲስተም", "Sisteemii"],
};

export const NOTIFICATION_CHANNEL_LABELS: Record<string, LocalizedLabel> = {
  SSE: ["Dashboard", "ዳሽቦርድ", "Daashboordii"],
  PUSH: ["Web Push", "የድር ማሳወቂያ", "Web Push"],
  TELEGRAM_OWNER: [
    "Telegram (owner DM)",
    "ቴሌግራም (የባለቤት መልእክት)",
    "Telegram (Ergaa Abbaa Qabeenyaa)",
  ],
  TELEGRAM_BRANCH: [
    "Telegram (branch group)",
    "ቴሌግራም (የቅርንጫፍ ቡድን)",
    "Telegram (Garee Damee)",
  ],
  SMS: ["SMS", "ኤስኤምኤስ", "SMS"],
};

export const DELIVERY_STATUS_LABELS: Record<string, LocalizedLabel> = {
  PENDING: ["Pending", "በመጠበቅ ላይ", "Eegaa Jira"],
  SENT: ["Sent", "ተልቋል", "Ergameera"],
  FAILED: ["Failed", "አልተሳካም", "Hin Milkoofne"],
  DEAD: ["Dead", "ተቋርጧል", "Hin Ergame"],
  SKIPPED: ["Skipped", "ተዘሏል", "Darbameera"],
};

/** Safe lookup returning a triple so t(...label) always works. */
export function labelOf(
  map: Record<string, LocalizedLabel | undefined>,
  key: string,
): LocalizedLabel {
  return map[key] ?? [key, key, key];
}

export const VERIFY_STATUS_LABELS: Record<string, LocalizedLabel> = {
  PENDING: ["Pending", "በመጠበቅ ላይ", "Eegaa Jira"],
  VERIFIED: ["Verified", "ተረጋግጧል", "Mirkanaa'eera"],
  NOT_FOUND: ["Not found", "አልተገኘም", "Hin Argamne"],
  MISMATCH: ["Mismatch", "አይመሳሰልም", "Hin Walfakke"],
  ERROR: ["Provider error", "የአገልግሎት ስህተት", "Dogoggora Kennaa"],
};

export const SUBMITTED_BY_LABELS: Record<string, LocalizedLabel> = {
  CUSTOMER: ["Customer", "ደንበኛ", "Maamila"],
  ADMIN: ["Admin", "አስተዳዳሪ", "Bulchaa"],
};

export const ALLERGEN_LABELS: Record<Allergen, LocalizedLabel> = {
  NUTS: ["Nuts", "የዕፅዋት ፍሬዎች", "Midhaan"],
  GLUTEN: ["Gluten", "ግሉተን", "Glutan"],
  DAIRY: ["Dairy", "የወተት ተዋጽኦ", "Aannan"],
  EGGS: ["Eggs", "እንቁላል", "Hanqaaquu"],
  SOY: ["Soy", "አኩሪ አተር", "Soy"],
  SESAME: ["Sesame", "ሰሊጥ", "Salixa"],
  FISH: ["Fish", "ዓሣ", "Qurxummii"],
  SHELLFISH: ["Shellfish", "የባህር ምግብ", "Cochalii bishaanii"],
};


/* ─── Unified status tones (Phase 9) ─────────────────────────────────────── */

export type StatusTone = "neutral" | "info" | "warning" | "success" | "danger";

export interface StatusMeta {
  label: LocalizedLabel;
  tone: StatusTone;
}

export const ORDER_STATUS_META: Record<OrderStatus, StatusMeta> = {
  AWAITING_PAYMENT: { label: ORDER_STATUS_LABELS.AWAITING_PAYMENT, tone: "neutral" },
  PAID: { label: ORDER_STATUS_LABELS.PAID, tone: "info" },
  PREPARING: { label: ORDER_STATUS_LABELS.PREPARING, tone: "warning" },
  READY: { label: ORDER_STATUS_LABELS.READY, tone: "success" },
  OUT_FOR_DELIVERY: { label: ORDER_STATUS_LABELS.OUT_FOR_DELIVERY, tone: "info" },
  COMPLETED: { label: ORDER_STATUS_LABELS.COMPLETED, tone: "neutral" },
  CANCELLED: { label: ORDER_STATUS_LABELS.CANCELLED, tone: "danger" },
  EXPIRED: { label: ORDER_STATUS_LABELS.EXPIRED, tone: "neutral" },
};

export const PAYMENT_STATUS_META: Record<PaymentStatus, StatusMeta> = {
  UNPAID: { label: PAYMENT_STATUS_LABELS.UNPAID, tone: "neutral" },
  SUBMITTED: { label: PAYMENT_STATUS_LABELS.SUBMITTED, tone: "info" },
  VERIFYING: { label: PAYMENT_STATUS_LABELS.VERIFYING, tone: "info" },
  NEEDS_REVIEW: { label: PAYMENT_STATUS_LABELS.NEEDS_REVIEW, tone: "warning" },
  NEEDS_PROOF: { label: PAYMENT_STATUS_LABELS.NEEDS_PROOF, tone: "warning" },
  PAID: { label: PAYMENT_STATUS_LABELS.PAID, tone: "success" },
  FAILED: { label: PAYMENT_STATUS_LABELS.FAILED, tone: "danger" },
  REFUNDED: { label: PAYMENT_STATUS_LABELS.REFUNDED, tone: "neutral" },
};

export const VERIFY_STATUS_META: Record<string, StatusMeta> = {
  VERIFIED: { label: VERIFY_STATUS_LABELS.VERIFIED, tone: "success" },
  PENDING: { label: VERIFY_STATUS_LABELS.PENDING, tone: "info" },
  NOT_FOUND: { label: VERIFY_STATUS_LABELS.NOT_FOUND, tone: "danger" },
  MISMATCH: { label: VERIFY_STATUS_LABELS.MISMATCH, tone: "danger" },
  ERROR: { label: VERIFY_STATUS_LABELS.ERROR, tone: "danger" },
};

export function statusMetaOf<T extends string>(
  map: Record<T, StatusMeta>,
  key: T | string,
): StatusMeta {
  const found = (map as Record<string, StatusMeta | undefined>)[key];
  return found ?? { label: [String(key), String(key), String(key)], tone: "neutral" };
}
