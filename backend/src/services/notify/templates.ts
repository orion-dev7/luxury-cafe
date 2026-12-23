export type TemplateLanguage = 'en' | 'am';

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
      : `ሉክሸሪ ካፌ፦ ትዕዛዝ ${c.orderNumber} ተሰርዟል።`,
  DAILY_SUMMARY: (c) => `ሉክሸሪ ካፌ፦ የዕለቱ ማጠቃለያ፦ ${c.reason || 'ዝርዝሩን በዳሽቦርድ ይመልከቱ።'}`,
  SYSTEM: (c) => `ሉክሸሪ ካፌ፦ ${c.reason || 'የማሳወቂያ ሙከራ።'}`,
};

/** Render an SMS template in English or Amharic, capped at 160 characters. */
export const renderSmsTemplate = (
  eventType: string,
  context: TemplateContext,
  language: TemplateLanguage = 'en'
): string => {
  const templates = language === 'am' ? AM : EN;
  const builder =
    templates[eventType] ||
    ((c: TemplateContext) => `Luxury Café: ${c.reason || eventType.replace(/_/g, ' ').toLowerCase()}`);
  return clampSms(builder(context), SMS_MAX_LENGTH);
};

/** Build the Telegram message body for an order event. */
export const renderTelegramMessage = (
  eventType: string,
  payload: Record<string, any> = {}
): string => {
  const orderNumber = payload.orderNumber || '—';
  const customer = payload.customerName ? ` · ${payload.customerName}` : '';
  const total = typeof payload.total === 'number' ? ` · ${payload.total.toFixed(2)} ETB` : '';
  const branch = payload.branchName ? `\n${payload.branchName}` : '';

  switch (eventType) {
    case 'ORDER_PAID':
      return `💰 Order #${orderNumber} paid${customer}${total}${branch}`;
    case 'PAYMENT_NEEDS_REVIEW':
      return `⚠️ Payment needs review — Order #${orderNumber}${payload.reason ? `\n${payload.reason}` : ''}${branch}`;
    case 'PAYMENT_FAILED':
      return `❌ Payment failed — Order #${orderNumber}${payload.reason ? `\n${payload.reason}` : ''}${branch}`;
    case 'ORDER_PREPARING':
      return `👨‍🍳 Order #${orderNumber} is being prepared${branch}`;
    case 'ORDER_READY':
      return `✅ Order #${orderNumber} is ready${payload.orderType === 'DELIVERY' ? ' for pickup by staff' : ''}${branch}`;
    case 'ORDER_OUT_FOR_DELIVERY':
      return `🛵 Order #${orderNumber} is out for delivery${payload.deliveryZoneName ? ` — ${payload.deliveryZoneName}` : ''}${branch}`;
    case 'ORDER_DELIVERED':
      return `📦 Order #${orderNumber} completed/delivered${branch}`;
    case 'ORDER_CANCELLED':
      return `🚫 Order #${orderNumber} cancelled${payload.refundedAmount ? ` (refund ${payload.refundedAmount} ETB)` : ''}${payload.reason ? `\n${payload.reason}` : ''}${branch}`;
    case 'DAILY_SUMMARY':
      return `📊 ${payload.title || 'Daily summary'}${branch}\n${payload.message || payload.summary || ''}`;
    default:
      return `🔔 ${payload.title || eventType}${branch}${payload.message ? `\n${payload.message}` : ''}`;
  }
};
