export type TemplateLanguage = 'en' | 'am' | 'om';

export const SMS_MAX_LENGTH = 160;

export interface TemplateContext {
  orderNumber?: string;
  branchName?: string;
  customerName?: string;
  total?: number;
  reason?: string;
  refundedAmount?: number;
}

/** Truncate to ≤160 characters without splitting surrogate pairs. */
export const clampSms = (text: string, maxLength: number = SMS_MAX_LENGTH): string => {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxLength) return normalized;
  const chars = Array.from(normalized);
  if (chars.length <= maxLength) return normalized;
  return `${chars.slice(0, Math.max(0, maxLength - 1)).join('')}…`;
};

const EN: Record<string, (c: TemplateContext) => string> = {
  ORDER_PAID: (c) =>
    `Luxury Café: Payment received for order ${c.orderNumber}. We are preparing your order.`,
  PAYMENT_NEEDS_REVIEW: (c) =>
    `Luxury Café: We received payment for order ${c.orderNumber} and are reviewing it.`,
  PAYMENT_FAILED: (c) =>
    `Luxury Café: Payment for order ${c.orderNumber} could not be verified. Check your transaction reference and try again.`,
  ORDER_PREPARING: (c) => `Luxury Café: Order ${c.orderNumber} is being prepared.`,
  ORDER_READY: (c) =>
    `Luxury Café: Order ${c.orderNumber} is ready for pickup at ${c.branchName || 'the branch'}.`,
  ORDER_OUT_FOR_DELIVERY: (c) =>
    `Luxury Café: Order ${c.orderNumber} is out for delivery.`,
  ORDER_DELIVERED: (c) =>
    `Luxury Café: Order ${c.orderNumber} has been delivered. Enjoy!`,
  ORDER_CANCELLED: (c) =>
    c.refundedAmount
      ? `Luxury Café: Order ${c.orderNumber} was cancelled and refunded (${c.refundedAmount} ETB).`
      : `Luxury Café: Order ${c.orderNumber} was cancelled.${c.reason ? ` ${c.reason}` : ''}`,
  ORDER_CANCEL_REQUESTED: (c) =>
    `Luxury Café: We received your request to cancel order ${c.orderNumber}. The branch will confirm shortly.`,
  DAILY_SUMMARY: (c) => `Luxury Café daily summary: ${c.reason || 'See dashboard for details.'}`,
  SYSTEM: (c) => `Luxury Café: ${c.reason || 'Notification test.'}`,
};

const AM: Record<string, (c: TemplateContext) => string> = {
  ORDER_PAID: (c) =>
    `ሉክሸሪ ካፌ፦ ለትዕዛዝ ${c.orderNumber} ክፍያ ተቀብለናል። ትዕዛዝዎን በማዘጋጀት ላይ ነን።`,
  PAYMENT_NEEDS_REVIEW: (c) =>
    `ሉክሸሪ ካፌ፦ ለትዕዛዝ ${c.orderNumber} የቀረበውን ክፍያ በመመርመር ላይ ነን።`,
  PAYMENT_FAILED: (c) =>
    `ሉክሸሪ ካፌ፦ የትዕዛዝ ${c.orderNumber} ክፍያ ሊረጋገጥ አልቻለም። የግብይት ማጣቀሻውን ያረጋግጡ።`,
  ORDER_PREPARING: (c) => `ሉክሸሪ ካፌ፦ ትዕዛዝ ${c.orderNumber} በዝግጅት ላይ ነው።`,
  ORDER_READY: (c) =>
    `ሉክሸሪ ካፌ፦ ትዕዛዝ ${c.orderNumber} ተዘጋጅቷል፤ ከ${c.branchName || 'ቅርንጫፉ'} ይውሰዱ።`,
  ORDER_OUT_FOR_DELIVERY: (c) =>
    `ሉክሸሪ ካፌ፦ ትዕዛዝ ${c.orderNumber} ወደ ማድረስ ተወጥቷል።`,
  ORDER_DELIVERED: (c) =>
    `ሉክሸሪ ካፌ፦ ትዕዛዝ ${c.orderNumber} ደርሷል። በልባትዎ ይበሉ!`,
  ORDER_CANCELLED: (c) =>
    c.refundedAmount
      ? `ሉክሸሪ ካፌ፦ ትዕዛዝ ${c.orderNumber} ተሰርዟል፤ ክፍያው (${c.refundedAmount} ብር) ተመላሽ ሆኗል።`
      : `ሉክሸሪ ካፌ፦ ትዕዛዝ ${c.orderNumber} ተሰርዟል።${c.reason ? ` ${c.reason}` : ''}`,
  ORDER_CANCEL_REQUESTED: (c) =>
    `ሉክሸሪ ካፌ፦ የትዕዛዝ ${c.orderNumber} የስረዛ ጥያቄዎን ተቀብለናል። ቅርንጫፉ በቅርቡ ያረጋግጣል።`,
  DAILY_SUMMARY: (c) => `ሉክሸሪ ካፌ፦ የዕለቱ ማጠቃለያ፦ ${c.reason || 'ዝርዝሩን በዳሽቦርድ ይመልከቱ።'}`,
  SYSTEM: (c) => `ሉክሸሪ ካፌ፦ ${c.reason || 'የማሳወቂያ ሙከራ።'}`,
};

const OM: Record<string, (c: TemplateContext) => string> = {
  ORDER_PAID: (c) =>
    `Luxury Café: Kaffaltiin ajaja ${c.orderNumber} fudhatame. Ajaja keessan qopheessaa jirra.`,
  PAYMENT_NEEDS_REVIEW: (c) =>
    `Luxury Café: Kaffaltii ajaja ${c.orderNumber} fudhannee ilaalaa jirra.`,
  PAYMENT_FAILED: (c) =>
    `Luxury Café: Kaffaltiin ajaja ${c.orderNumber} hin mirkanaa'ine. Lakkoofsa galmee keessan mirkaneessaa.`,
  ORDER_PREPARING: (c) => `Luxury Café: Ajajni ${c.orderNumber} qophaa'aa jira.`,
  ORDER_READY: (c) =>
    `Luxury Café: Ajajni ${c.orderNumber} qophaa'e; damee ${c.branchName || 'kanaa'} irraa fudhadhaa.`,
  ORDER_OUT_FOR_DELIVERY: (c) =>
    `Luxury Café: Ajajni ${c.orderNumber} geessaa jira.`,
  ORDER_DELIVERED: (c) =>
    `Luxury Café: Ajajni ${c.orderNumber} geymeera. Nyaata gaarii!`,
  ORDER_CANCELLED: (c) =>
    c.refundedAmount
      ? `Luxury Café: Ajajni ${c.orderNumber} haqame; kaffaltiin (${c.refundedAmount} ETB) deebi'e.`
      : `Luxury Café: Ajajni ${c.orderNumber} haqame.${c.reason ? ` ${c.reason}` : ''}`,
  ORDER_CANCEL_REQUESTED: (c) =>
    `Luxury Café: Gaaffii ajaja ${c.orderNumber} haquu fudhanne. Dameen dhiyootti mirkaneessa.`,
  DAILY_SUMMARY: (c) =>
    `Luxury Café: Cuunfaa guyyaa: ${c.reason || "Bal'ina dashboard irratti ilaalaa."}`,
  SYSTEM: (c) => `Luxury Café: ${c.reason || 'Qormaata beeksisaa.'}`,
};

const SMS_TEMPLATES: Record<TemplateLanguage, Record<string, (c: TemplateContext) => string>> = {
  en: EN,
  am: AM,
  om: OM,
};

/** Render an SMS template in English, Amharic or Afaan Oromoo, capped at 160 characters. */
export const renderSmsTemplate = (
  eventType: string,
  context: TemplateContext,
  language: TemplateLanguage = 'en'
): string => {
  const templates = SMS_TEMPLATES[language] || EN;
  const builder =
    templates[eventType] ||
    ((c: TemplateContext) => `Luxury Café: ${c.reason || eventType.replace(/_/g, ' ').toLowerCase()}`);
  return clampSms(builder(context), SMS_MAX_LENGTH);
};

interface TelegramCopy {
  paid: (c: string, total: string, branch: string) => string;
  needsReview: (num: string, reason: string, branch: string) => string;
  failed: (num: string, reason: string, branch: string) => string;
  preparing: (num: string, branch: string) => string;
  ready: (num: string, pickup: string, branch: string) => string;
  outForDelivery: (num: string, zone: string, branch: string) => string;
  delivered: (num: string, branch: string) => string;
  cancelled: (num: string, refund: string, reason: string, branch: string) => string;
  cancelRequested: (num: string, reason: string, branch: string) => string;
  dailySummary: (title: string, branch: string, body: string) => string;
  fallback: (title: string, branch: string, body: string) => string;
}

const TELEGRAM_COPY: Record<TemplateLanguage, TelegramCopy> = {
  en: {
    paid: (c, total, branch) => `💰 Order #${c} paid${total}${branch}`,
    needsReview: (num, reason, branch) =>
      `⚠️ Payment needs review — Order #${num}${reason ? `\n${reason}` : ''}${branch}`,
    failed: (num, reason, branch) =>
      `❌ Payment failed — Order #${num}${reason ? `\n${reason}` : ''}${branch}`,
    preparing: (num, branch) => `👨‍🍳 Order #${num} is being prepared${branch}`,
    ready: (num, pickup, branch) => `✅ Order #${num} is ready${pickup}${branch}`,
    outForDelivery: (num, zone, branch) =>
      `🛵 Order #${num} is out for delivery${zone ? ` — ${zone}` : ''}${branch}`,
    delivered: (num, branch) => `📦 Order #${num} completed/delivered${branch}`,
    cancelled: (num, refund, reason, branch) =>
      `🚫 Order #${num} cancelled${refund ? ` (refund ${refund} ETB)` : ''}${reason ? `\n${reason}` : ''}${branch}`,
    cancelRequested: (num, reason, branch) =>
      `🚫 Cancellation requested — Order #${num}${reason ? `\n${reason}` : ''}${branch}`,
    dailySummary: (title, branch, body) => `📊 ${title}${branch}\n${body}`,
    fallback: (title, branch, body) => `🔔 ${title}${branch}${body ? `\n${body}` : ''}`,
  },
  am: {
    paid: (c, total, branch) => `💰 ትዕዛዝ #${c} ተከፍሏል${total}${branch}`,
    needsReview: (num, reason, branch) =>
      `⚠️ ክፍያ መመርመር ይፈልጋል — ትዕዛዝ #${num}${reason ? `\n${reason}` : ''}${branch}`,
    failed: (num, reason, branch) =>
      `❌ ክፍያ አልተሳካም — ትዕዛዝ #${num}${reason ? `\n${reason}` : ''}${branch}`,
    preparing: (num, branch) => `👨‍🍳 ትዕዛዝ #${num} በዝግጅት ላይ${branch}`,
    ready: (num, pickup, branch) => `✅ ትዕዛዝ #${num} ተዘጋጅቷል${pickup}${branch}`,
    outForDelivery: (num, zone, branch) =>
      `🛵 ትዕዛዝ #${num} ወደ ማድረስ ተወጥቷል${zone ? ` — ${zone}` : ''}${branch}`,
    delivered: (num, branch) => `📦 ትዕዛዝ #${num} ተጠናቋል/ደርሷል${branch}`,
    cancelled: (num, refund, reason, branch) =>
      `🚫 ትዕዛዝ #${num} ተሰርዟል${refund ? ` (ተመላሽ ${refund} ብር)` : ''}${reason ? `\n${reason}` : ''}${branch}`,
    cancelRequested: (num, reason, branch) =>
      `🚫 የስረዛ ጥያቄ — ትዕዛዝ #${num}${reason ? `\n${reason}` : ''}${branch}`,
    dailySummary: (title, branch, body) => `📊 ${title}${branch}\n${body}`,
    fallback: (title, branch, body) => `🔔 ${title}${branch}${body ? `\n${body}` : ''}`,
  },
  om: {
    paid: (c, total, branch) => `💰 Ajajni #${c} kaffalame${total}${branch}`,
    needsReview: (num, reason, branch) =>
      `⚠️ Kaffaltiin ilaalcha barbaada — Ajaja #${num}${reason ? `\n${reason}` : ''}${branch}`,
    failed: (num, reason, branch) =>
      `❌ Kaffaltiin hin milkoofne — Ajaja #${num}${reason ? `\n${reason}` : ''}${branch}`,
    preparing: (num, branch) => `👨‍🍳 Ajajni #${num} qophaa'aa jira${branch}`,
    ready: (num, pickup, branch) => `✅ Ajajni #${num} qophaa'eera${pickup}${branch}`,
    outForDelivery: (num, zone, branch) =>
      `🛵 Ajajni #${num} geessaa jira${zone ? ` — ${zone}` : ''}${branch}`,
    delivered: (num, branch) => `📦 Ajajni #${num} xumurame/geeyame${branch}`,
    cancelled: (num, refund, reason, branch) =>
      `🚫 Ajajni #${num} haqame${refund ? ` (deebii ${refund} ETB)` : ''}${reason ? `\n${reason}` : ''}${branch}`,
    cancelRequested: (num, reason, branch) =>
      `🚫 Gaaffii haquu — Ajaja #${num}${reason ? `\n${reason}` : ''}${branch}`,
    dailySummary: (title, branch, body) => `📊 ${title}${branch}\n${body}`,
    fallback: (title, branch, body) => `🔔 ${title}${branch}${body ? `\n${body}` : ''}`,
  },
};

const localizedField = (
  primary: string | undefined,
  am: string | undefined,
  om: string | undefined,
  language: TemplateLanguage
): string => {
  if (language === 'am') return am || primary || '';
  if (language === 'om') return om || primary || '';
  return primary || am || om || '';
};

/** One line per ordered item with localized selected options for Telegram. */
export const renderTelegramItemLines = (
  items: unknown,
  language: TemplateLanguage = 'en'
): string => {
  if (!Array.isArray(items) || items.length === 0) return '';
  const lines: string[] = [];
  for (const raw of items) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, any>;
    const name = localizedField(item.name, item.nameAm, item.nameOm, language).trim();
    if (!name) continue;
    const quantity = Math.max(1, Math.floor(Number(item.quantity) || 1));
    const options = (Array.isArray(item.selectedOptions) ? item.selectedOptions : [])
      .map((option: any) =>
        localizedField(option?.optionName, option?.optionNameAm, option?.optionNameOm, language).trim()
      )
      .filter(Boolean);
    lines.push(`${quantity}× ${name}${options.length ? ` (${options.join(', ')})` : ''}`);
  }
  return lines.join('\n');
};

/** Build the Telegram message body for an order event in en/am/om. */
export const renderTelegramMessage = (
  eventType: string,
  payload: Record<string, any> = {},
  language: TemplateLanguage = 'en'
): string => {
  const copy = TELEGRAM_COPY[language] || TELEGRAM_COPY.en;
  const orderNumber = payload.orderNumber || '—';
  const customer = payload.customerName ? ` · ${payload.customerName}` : '';
  const total = typeof payload.total === 'number' ? ` · ${payload.total.toFixed(2)} ETB` : '';
  const branch = payload.branchName ? `\n${payload.branchName}` : '';
  const pickup = payload.orderType === 'DELIVERY' ? '' : '';

  let message: string;
  switch (eventType) {
    case 'ORDER_PAID':
      message = copy.paid(`${orderNumber}${customer}`, total, branch);
      break;
    case 'PAYMENT_NEEDS_REVIEW':
      message = copy.needsReview(orderNumber, payload.reason || '', branch);
      break;
    case 'PAYMENT_FAILED':
      message = copy.failed(orderNumber, payload.reason || '', branch);
      break;
    case 'ORDER_PREPARING':
      message = copy.preparing(orderNumber, branch);
      break;
    case 'ORDER_READY':
      message = copy.ready(orderNumber, pickup, branch);
      break;
    case 'ORDER_OUT_FOR_DELIVERY':
      message = copy.outForDelivery(orderNumber, payload.deliveryZoneName || '', branch);
      break;
    case 'ORDER_DELIVERED':
      message = copy.delivered(orderNumber, branch);
      break;
    case 'ORDER_CANCELLED':
      message = copy.cancelled(
        orderNumber,
        payload.refundedAmount ? String(payload.refundedAmount) : '',
        payload.reason || '',
        branch
      );
      break;
    case 'ORDER_CANCEL_REQUESTED':
      message = copy.cancelRequested(orderNumber, payload.reason || '', branch);
      break;
    case 'DAILY_SUMMARY':
      message = copy.dailySummary(
        payload.title || 'Daily summary',
        branch,
        payload.message || payload.summary || ''
      );
      break;
    default:
      message = copy.fallback(
        payload.title || eventType,
        branch,
        payload.message || ''
      );
      break;
  }
  if (eventType !== 'DAILY_SUMMARY' && eventType !== 'SYSTEM') {
    const itemsBlock = renderTelegramItemLines(payload.items, language);
    if (itemsBlock) message += `\n${itemsBlock}`;
  }
  return message;
};
