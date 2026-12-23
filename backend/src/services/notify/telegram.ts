import crypto from 'crypto';
import { env } from '../../config/env';
import { OrderStatus, OrderType } from '../../models/Order';

export const TELEGRAM_API_BASE = 'https://api.telegram.org';

export type TelegramAction = 'prep' | 'ready' | 'out' | 'done';

export const TELEGRAM_ACTIONS: TelegramAction[] = ['prep', 'ready', 'out', 'done'];

export const ACTION_TO_STATUS: Record<TelegramAction, OrderStatus> = {
  prep: OrderStatus.PREPARING,
  ready: OrderStatus.READY,
  out: OrderStatus.OUT_FOR_DELIVERY,
  done: OrderStatus.COMPLETED,
};

export const isTelegramAction = (value: unknown): value is TelegramAction =>
  typeof value === 'string' && (TELEGRAM_ACTIONS as string[]).includes(value);

export const isTelegramConfigured = (): boolean => Boolean(env.TELEGRAM_BOT_TOKEN);

const callbackSecret = (): string =>
  env.TELEGRAM_WEBHOOK_SECRET || env.JWT_SECRET || 'dev-secret-do-not-use-in-prod';

export const signTelegramCallback = (orderId: string, action: string): string =>
  crypto
    .createHmac('sha256', callbackSecret())
    .update(`${orderId}:${action}`)
    .digest('base64url')
    .slice(0, 16);

/** callback_data = `<orderId>:<action>:<hmac16>` (≤64 bytes). */
export const buildCallbackData = (orderId: string, action: TelegramAction): string =>
  `${orderId}:${action}:${signTelegramCallback(orderId, action)}`;

export interface ParsedCallback {
  orderId: string;
  action: TelegramAction;
}

export const verifyCallbackData = (data: unknown): ParsedCallback | null => {
  if (typeof data !== 'string') return null;
  const parts = data.split(':');
  if (parts.length !== 3) return null;
  const [orderId, action, signature] = parts;
  if (!/^[a-f0-9]{24}$/i.test(orderId)) return null;
  if (!isTelegramAction(action)) return null;
  const expected = signTelegramCallback(orderId, action);
  const left = Buffer.from(signature);
  const right = Buffer.from(expected);
  if (left.length !== right.length) return null;
  if (!crypto.timingSafeEqual(left, right)) return null;
  return { orderId, action };
};

export interface TelegramInlineButton {
  text: string;
  callback_data?: string;
  url?: string;
}

export interface TelegramReplyMarkup {
  inline_keyboard: TelegramInlineButton[][];
}

export interface TelegramOrderLike {
  _id?: unknown;
  id?: unknown;
  status?: string;
  orderType?: string;
}

export const buildOrderKeyboard = (
  order: TelegramOrderLike
): TelegramReplyMarkup | undefined => {
  const orderId = String(order._id ?? order.id ?? '');
  if (!orderId) return undefined;
  const buttons: TelegramInlineButton[] = [];
  const callback = (text: string, action: TelegramAction) => ({
    text,
    callback_data: buildCallbackData(orderId, action),
  });

  switch (order.status) {
    case OrderStatus.PAID:
      buttons.push(callback('👨‍🍳 Preparing', 'prep'));
      break;
    case OrderStatus.PREPARING:
      buttons.push(callback('✅ Ready', 'ready'));
      break;
    case OrderStatus.READY:
      if (order.orderType === OrderType.DELIVERY) {
        buttons.push(callback('🛵 Out for delivery', 'out'));
      } else {
        buttons.push(callback('✅ Completed', 'done'));
      }
      break;
    case OrderStatus.OUT_FOR_DELIVERY:
      buttons.push(callback('📦 Delivered', 'done'));
      break;
    default:
      break;
  }

  const rows: TelegramInlineButton[][] = [];
  if (buttons.length > 0) rows.push(buttons);
  rows.push([
    {
      text: '🧾 View',
      url: `${env.ADMIN_BASE_URL.replace(/\/+$/, '')}/admin/orders?order=${encodeURIComponent(orderId)}`,
    },
  ]);
  return { inline_keyboard: rows };
};

export interface TelegramSendResult {
  ok: boolean;
  skipped?: boolean;
  messageId?: string;
  error?: string;
}

/** Call a Telegram Bot API method. Never throws. */
export const callTelegram = async (
  method: string,
  payload: Record<string, unknown>
): Promise<{ ok: boolean; result?: any; error?: string; skipped?: boolean }> => {
  if (!env.TELEGRAM_BOT_TOKEN) {
    return { ok: false, skipped: true, error: 'Telegram bot is not configured' };
  }
  try {
    const response = await fetch(`${TELEGRAM_API_BASE}/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    });
    const body: any = await response.json().catch(() => null);
    if (!response.ok || !body?.ok) {
      return {
        ok: false,
        error: body?.description || `Telegram ${method} failed (HTTP ${response.status})`,
      };
    }
    return { ok: true, result: body.result };
  } catch (error: any) {
    return { ok: false, error: error?.message || 'Could not reach Telegram' };
  }
};

export const sendTelegramMessage = async (input: {
  chatId: string;
  text: string;
  replyMarkup?: TelegramReplyMarkup;
}): Promise<TelegramSendResult> => {
  const result = await callTelegram('sendMessage', {
    chat_id: input.chatId,
    text: input.text,
    disable_web_page_preview: true,
    ...(input.replyMarkup ? { reply_markup: input.replyMarkup } : {}),
  });
  if (result.ok) {
    return { ok: true, messageId: String(result.result?.message_id ?? '') };
  }
  return { ok: false, skipped: result.skipped, error: result.error };
};

export const answerCallbackQuery = async (
  callbackQueryId: string,
  text: string
): Promise<void> => {
  await callTelegram('answerCallbackQuery', {
    callback_query_id: callbackQueryId,
    text: text.slice(0, 200),
    show_alert: false,
  });
};

export const editMessageKeyboard = async (
  chatId: string,
  messageId: number,
  replyMarkup?: TelegramReplyMarkup
): Promise<void> => {
  await callTelegram('editMessageReplyMarkup', {
    chat_id: chatId,
    message_id: messageId,
    reply_markup: replyMarkup ?? { inline_keyboard: [] },
  });
};

let botUsernameCache: { value: string | null; at: number } | null = null;

export const getTelegramBotUsername = async (): Promise<string | null> => {
  if (!env.TELEGRAM_BOT_TOKEN) return null;
  if (botUsernameCache && Date.now() - botUsernameCache.at < 5 * 60_000) {
    return botUsernameCache.value;
  }
  const result = await callTelegram('getMe', {});
  const username =
    result.ok && typeof result.result?.username === 'string'
      ? result.result.username
      : null;
  botUsernameCache = { value: username, at: Date.now() };
  return username;
};
