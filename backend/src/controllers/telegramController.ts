import { Request, Response } from 'express';
import crypto from 'crypto';
import mongoose from 'mongoose';
import { env } from '../config/env';
import Order from '../models/Order';
import User, { UserRole } from '../models/User';
import Branch from '../models/Branch';
import NotificationEvent from '../models/NotificationEvent';
import TelegramPairing, {
  TelegramPairingPurpose,
} from '../models/TelegramPairing';
import {
  ACTION_TO_STATUS,
  answerCallbackQuery,
  buildOrderKeyboard,
  editMessageKeyboard,
  sendTelegramMessage,
  verifyCallbackData,
} from '../services/notify/telegram';
import { resolveOwnerChatIds } from '../services/notify/worker';
import { applyOrderStatusTransition } from '../services/orderTransitions';

const parsePayload = (body: unknown): any => {
  if (Buffer.isBuffer(body)) {
    try {
      return JSON.parse(body.toString('utf8'));
    } catch {
      return null;
    }
  }
  if (typeof body === 'string') {
    try {
      return JSON.parse(body);
    } catch {
      return null;
    }
  }
  return body;
};

const safeEqual = (a: string, b: string): boolean => {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
};

const chatAllowedForOrder = async (chatId: string, order: any): Promise<boolean> => {
  if (!chatId) return false;
  const ownerChats = await resolveOwnerChatIds();
  if (ownerChats.includes(chatId)) return true;
  if (!mongoose.Types.ObjectId.isValid(String(order.branchId))) return false;
  const branch: any = await Branch.findById(order.branchId)
    .select('telegramGroupId')
    .lean();
  return Boolean(branch?.telegramGroupId && String(branch.telegramGroupId) === chatId);
};

const handleStartCommand = async (message: any): Promise<void> => {
  const chatId = String(message.chat?.id ?? '');
  const isPrivate = message.chat?.type === 'private';
  if (!chatId) return;
  const text = String(message.text ?? '').trim();
  const parts = text.split(/\s+/);
  const code = (parts[1] || '').trim().toUpperCase();

  if (!code) {
    if (isPrivate) {
      await sendTelegramMessage({
        chatId,
        text: 'Welcome to Luxury Café alerts. Open Settings → Notifications in the admin dashboard and generate a pairing code, then send /start <code> here.',
      });
    }
    return;
  }

  const pairing = await TelegramPairing.findOne({
    code,
    expiresAt: { $gt: new Date() },
    $or: [{ usedAt: null }, { usedAt: { $exists: false } }],
  });
  if (!pairing) {
    await sendTelegramMessage({
      chatId,
      text: 'That pairing code is invalid or has expired. Generate a new one in Settings → Notifications.',
    });
    return;
  }

  if (pairing.purpose === TelegramPairingPurpose.BRANCH && isPrivate) {
    await sendTelegramMessage({
      chatId,
      text: 'This code links a branch group. Add the bot to the branch group and send /start <code> there.',
    });
    return;
  }
  if (pairing.purpose === TelegramPairingPurpose.OWNER && !isPrivate) {
    await sendTelegramMessage({
      chatId,
      text: 'This code links the owner account. Send /start <code> in a private chat with the bot.',
    });
    return;
  }

  pairing.usedAt = new Date();
  pairing.telegramChatId = chatId;
  await pairing.save();

  if (pairing.purpose === TelegramPairingPurpose.BRANCH) {
    if (!pairing.branchId) {
      await sendTelegramMessage({ chatId, text: 'Pairing failed: branch not found.' });
      return;
    }
    const branch = await Branch.findByIdAndUpdate(
      pairing.branchId,
      { $set: { telegramGroupId: chatId } },
      { new: true }
    );
    await sendTelegramMessage({
      chatId,
      text: branch
        ? `Linked to ${branch.name}. New orders and updates for this branch will appear here.`
        : 'Pairing failed: branch not found.',
    });
    return;
  }

  if (pairing.userId) {
    await User.findByIdAndUpdate(pairing.userId, { $set: { telegramChatId: chatId } });
  }
  await sendTelegramMessage({
    chatId,
    text: 'Owner alerts linked. You will receive paid-order and review alerts in this chat.',
  });
};

const handleCallbackQuery = async (callbackQuery: any): Promise<void> => {
  const callbackId = String(callbackQuery?.id ?? '');
  const data = callbackQuery?.data;
  const chatId = String(callbackQuery?.message?.chat?.id ?? '');
  const messageId = Number(callbackQuery?.message?.message_id);

  const parsed = verifyCallbackData(data);
  if (!parsed) {
    if (callbackId) await answerCallbackQuery(callbackId, 'Invalid or expired action.');
    return;
  }

  const order = await Order.findById(parsed.orderId);
  if (!order) {
    if (callbackId) await answerCallbackQuery(callbackId, 'Order not found.');
    return;
  }

  if (!(await chatAllowedForOrder(chatId, order))) {
    if (callbackId) await answerCallbackQuery(callbackId, 'This chat is not allowed to update orders.');
    return;
  }

  const nextStatus = ACTION_TO_STATUS[parsed.action];
  try {
    await applyOrderStatusTransition(order, nextStatus, { source: 'telegram' });
    if (callbackId) {
      await answerCallbackQuery(
        callbackId,
        `Order #${order.orderNumber} moved to ${nextStatus.replace(/_/g, ' ').toLowerCase()}`
      );
    }
    if (Number.isFinite(messageId) && messageId > 0) {
      const keyboard = buildOrderKeyboard(order);
      await editMessageKeyboard(chatId, messageId, keyboard);
    }
  } catch (error: any) {
    if (callbackId) {
      await answerCallbackQuery(callbackId, error?.message || 'Could not update order.');
    }
  }
};

// @desc    Telegram bot webhook (secret-token validated; /start pairing + inline buttons)
// @route   POST /api/webhooks/telegram
// @access  Public (validated by X-Telegram-Bot-Api-Secret-Token)
export const telegramWebhook = async (req: Request, res: Response) => {
  const secret = env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret) {
    return res
      .status(401)
      .json({ success: false, message: 'Telegram webhook secret is not configured' });
  }
  const rawHeader = req.headers['x-telegram-bot-api-secret-token'];
  const provided = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
  if (!provided || !safeEqual(String(provided), secret)) {
    return res
      .status(401)
      .json({ success: false, message: 'Invalid Telegram webhook secret' });
  }

  res.status(200).json({ ok: true });

  const update = parsePayload(req.body);
  if (!update) return;

  setImmediate(async () => {
    try {
      if (update.callback_query) {
        await handleCallbackQuery(update.callback_query);
      } else if (update.message?.text) {
        const text = String(update.message.text).trim();
        if (text.startsWith('/start')) {
          await handleStartCommand(update.message);
        }
      }
    } catch (error) {
      console.error('[webhooks/telegram] Handler failed:', error);
    }
  });
};

// @desc    AfroMessage SMS delivery report (DLR) webhook
// @route   POST /api/webhooks/afromessage
// @access  Public
export const afromessageWebhook = async (req: Request, res: Response) => {
  const expectedSecret = env.AFROMESSAGE_DLR_SECRET;
  if (expectedSecret) {
    const rawHeader = req.headers['x-afromessage-secret'];
    const headerSecret = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
    const rawQuery = req.query as Record<string, unknown>;
    const querySecret =
      typeof rawQuery.secret === 'string' ? rawQuery.secret : undefined;
    const provided = headerSecret || querySecret || '';
    if (!provided || !safeEqual(String(provided), expectedSecret)) {
      return res
        .status(401)
        .json({ success: false, message: 'Invalid SMS webhook secret' });
    }
  }

  const payload = parsePayload(req.body) || {};
  const query = req.query as Record<string, string>;
  const messageId =
    payload.message_id ??
    payload.messageId ??
    payload.id ??
    payload.response?.message_id ??
    query.message_id;
  const status = String(
    payload.status ??
      payload.delivery_status ??
      payload.dlr ??
      payload.response?.status ??
      query.status ??
      ''
  ).toLowerCase();

  if (!messageId) {
    return res.status(200).json({ ok: true });
  }

  try {
    const event = await NotificationEvent.findOne({
      'deliveries.providerMessageId': String(messageId),
    });
    if (event) {
      const delivery = event.deliveries.find(
        (d: any) => String(d.providerMessageId) === String(messageId)
      );
      if (delivery) {
        delivery.dlrStatus = status || 'unknown';
        const delivered = ['delivered', 'success', 'sent', 'ok', '1', 'true'].includes(status);
        const failed = ['failed', 'undelivered', 'rejected', 'expired', '0', 'false'].includes(status);
        if (delivered) delivery.deliveredAt = new Date();
        if (failed) delivery.lastError = `DLR: ${status}`;
        await event.save();
      }
    }
  } catch (error) {
    console.error('[webhooks/afromessage] DLR handling failed:', error);
  }

  res.status(200).json({ ok: true });
};
