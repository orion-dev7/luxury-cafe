import crypto from 'crypto';
import mongoose from 'mongoose';
import { env } from '../../config/env';
import NotificationEvent, {
  DeliveryStatus,
  INotificationDelivery,
  NotificationChannel,
} from '../../models/NotificationEvent';
import Branch from '../../models/Branch';
import User, { UserRole } from '../../models/User';
import PushSubscription from '../../models/PushSubscription';
import { broadcastToAdmin } from '../../controllers/sseController';
import {
  computeDeliveryFailure,
  isDeliveryDue,
  LEASE_DURATION_MS,
} from './backoff';
import {
  buildOrderKeyboard,
  isTelegramConfigured,
  sendTelegramMessage,
  type TelegramReplyMarkup,
} from './telegram';
import { getSmsProvider } from './sms';
import { isPushConfigured, sendWebPush } from './push';
import { renderSmsTemplate, renderTelegramMessage } from './templates';

export const WORKER_ID = `outbox-${process.pid}-${crypto.randomBytes(3).toString('hex')}`;

export interface DeliverySendOutcome {
  ok: boolean;
  skipped?: boolean;
  providerMessageId?: string;
  target?: string;
  error?: string;
}

const errorText = (error: unknown): string => {
  const message = error instanceof Error ? error.message : String(error ?? 'Unknown error');
  return message.slice(0, 950);
};

/** Owner Telegram chat ids: paired owner users + env fallback, deduped. */
export const resolveOwnerChatIds = async (): Promise<string[]> => {
  const ids = new Set<string>();
  if (env.TELEGRAM_OWNER_CHAT_ID) ids.add(env.TELEGRAM_OWNER_CHAT_ID.trim());
  try {
    const owners = await User.find({
      role: UserRole.OWNER,
      isActive: true,
      telegramChatId: { $nin: [null, ''] },
    })
      .select('telegramChatId')
      .lean();
    for (const owner of owners as any[]) {
      if (owner.telegramChatId) ids.add(String(owner.telegramChatId));
    }
  } catch {
    /* env fallback is still used */
  }
  return [...ids];
};

export const resolveBranchGroupChatId = async (branchId: unknown): Promise<string | null> => {
  try {
    if (!mongoose.Types.ObjectId.isValid(String(branchId))) return null;
    const branch: any = await Branch.findById(branchId).select('telegramGroupId').lean();
    const chatId = branch?.telegramGroupId;
    return typeof chatId === 'string' && chatId.trim() ? chatId.trim() : null;
  } catch {
    return null;
  }
};

const telegramKeyboardFor = (event: any): TelegramReplyMarkup | undefined => {
  if (!event.orderId) return undefined;
  return buildOrderKeyboard({
    _id: event.orderId,
    id: event.orderId,
    status: event.payload?.status,
    orderType: event.payload?.orderType,
  });
};

const sendTelegramToChats = async (
  chatIds: string[],
  event: any
): Promise<DeliverySendOutcome> => {
  const payloadLanguage = event.payload?.language;
  const language =
    payloadLanguage === 'am' ? 'am' : payloadLanguage === 'om' ? 'om' : 'en';
  const text = renderTelegramMessage(
    event.type,
    {
      ...(event.payload || {}),
      title: event.title,
      message: event.message,
    },
    language
  );
  const replyMarkup = telegramKeyboardFor(event);
  const messageIds: string[] = [];
  const errors: string[] = [];
  for (const chatId of chatIds) {
    const result = await sendTelegramMessage({ chatId, text, replyMarkup });
    if (result.ok) {
      if (result.messageId) messageIds.push(result.messageId);
    } else if (!result.skipped) {
      errors.push(result.error || `Telegram send to ${chatId} failed`);
    }
  }
  if (messageIds.length > 0) {
    return {
      ok: true,
      providerMessageId: messageIds.join(',').slice(0, 200),
      target: chatIds.join(',').slice(0, 200),
    };
  }
  if (errors.length > 0) {
    return { ok: false, error: errors.join('; ').slice(0, 950) };
  }
  return { ok: false, skipped: true, error: 'No Telegram chat configured' };
};

const deliverPush = async (event: any): Promise<DeliverySendOutcome> => {
  if (!isPushConfigured()) {
    return { ok: false, skipped: true, error: 'Web Push is not configured' };
  }
  const users = await User.find({
    isActive: true,
    $or: [{ role: UserRole.OWNER }, { branchIds: event.branchId }],
  })
    .select('_id')
    .lean();
  const userIds = users.map((u: any) => u._id);
  if (userIds.length === 0) {
    return { ok: false, skipped: true, error: 'No push subscribers' };
  }
  const subscriptions = await PushSubscription.find({
    userId: { $in: userIds },
    isActive: true,
  }).lean();
  if (subscriptions.length === 0) {
    return { ok: false, skipped: true, error: 'No push subscribers' };
  }

  const payload = {
    title: event.title,
    body: event.message,
    tag: `${event.type}:${event.orderId ? String(event.orderId) : String(event.branchId)}`,
    data: {
      url: `${env.ADMIN_BASE_URL.replace(/\/+$/, '')}/admin/orders${
        event.orderId ? `?order=${encodeURIComponent(String(event.orderId))}` : ''
      }`,
      orderId: event.orderId ? String(event.orderId) : undefined,
      type: event.type,
    },
  };

  let sent = 0;
  const errors: string[] = [];
  for (const sub of subscriptions as any[]) {
    const result = await sendWebPush(
      { endpoint: sub.endpoint, keys: sub.keys },
      payload
    );
    if (result.ok) {
      sent++;
    } else {
      if (result.expired) {
        await PushSubscription.updateOne(
          { _id: sub._id },
          { $set: { isActive: false }, $inc: { failureCount: 1 } }
        ).catch(() => undefined);
      }
      if (!result.skipped) errors.push(result.error || 'Push failed');
    }
  }
  if (sent > 0) {
    return { ok: true, target: `${sent} device(s)` };
  }
  if (errors.length > 0) {
    return { ok: false, error: errors.join('; ').slice(0, 950) };
  }
  return { ok: false, skipped: true, error: 'No active push subscriptions' };
};

const deliverSms = async (event: any): Promise<DeliverySendOutcome> => {
  const provider = getSmsProvider();
  if (!provider.isConfigured()) {
    return { ok: false, skipped: true, error: 'SMS provider is not configured' };
  }
  const rawPhone =
    event.payload?.customerPhone || event.payload?.deliveryAddress?.phone;
  if (!rawPhone) {
    return { ok: false, skipped: true, error: 'No customer phone number' };
  }
  const { normalizePhone } = await import('../verify/references.js');
  const to = normalizePhone(rawPhone) || String(rawPhone);
  const rawLanguage = event.payload?.language;
  const language = rawLanguage === 'am' ? 'am' : rawLanguage === 'om' ? 'om' : 'en';
  const message = renderSmsTemplate(event.type, event.payload || {}, language);
  const result = await provider.send({ to, message });
  if (result.ok) {
    return {
      ok: true,
      providerMessageId: result.providerMessageId,
      target: to,
    };
  }
  if (result.skipped) {
    return { ok: false, skipped: true, error: result.error };
  }
  return { ok: false, error: result.error || 'SMS send failed', target: to };
};

/** Send one delivery to its channel. Never throws. */
export const sendDelivery = async (
  event: any,
  delivery: INotificationDelivery
): Promise<DeliverySendOutcome> => {
  try {
    switch (delivery.channel) {
      case NotificationChannel.SSE:
        broadcastToAdmin(
          String(event.branchId),
          event.sseEvent || 'notification',
          event.sseData || {},
          String(event._id)
        );
        return { ok: true };

      case NotificationChannel.TELEGRAM_OWNER: {
        if (!isTelegramConfigured()) {
          return { ok: false, skipped: true, error: 'Telegram bot is not configured' };
        }
        const chats = await resolveOwnerChatIds();
        if (chats.length === 0) {
          return { ok: false, skipped: true, error: 'Owner Telegram chat is not paired' };
        }
        return sendTelegramToChats(chats, event);
      }

      case NotificationChannel.TELEGRAM_BRANCH: {
        if (!isTelegramConfigured()) {
          return { ok: false, skipped: true, error: 'Telegram bot is not configured' };
        }
        const chatId = await resolveBranchGroupChatId(event.branchId);
        if (!chatId) {
          return { ok: false, skipped: true, error: 'Branch Telegram group is not set' };
        }
        return sendTelegramToChats([chatId], event);
      }

      case NotificationChannel.SMS:
        return deliverSms(event);

      case NotificationChannel.PUSH:
        return deliverPush(event);

      default:
        return { ok: false, skipped: true, error: `Unknown channel ${delivery.channel}` };
    }
  } catch (error) {
    return { ok: false, error: errorText(error) };
  }
};

const buildClaimFilter = (
  eventId: unknown,
  deliveryId: unknown,
  now: Date
): Record<string, any> => ({
  _id: eventId,
  deliveries: {
    $elemMatch: {
      _id: deliveryId,
      status: { $in: [DeliveryStatus.PENDING, DeliveryStatus.FAILED] },
      nextAttemptAt: { $lte: now },
      $or: [{ leaseUntil: { $exists: false } }, { leaseUntil: null }, { leaseUntil: { $lte: now } }],
    },
  },
});

/** Atomically claim + send one delivery, then record the result (or backoff). */
export const processDelivery = async (
  event: any,
  delivery: INotificationDelivery,
  now: Date = new Date()
): Promise<{ sent: boolean; failed: boolean; skipped: boolean }> => {
  const leaseUntil = new Date(now.getTime() + LEASE_DURATION_MS);
  const claimed = await NotificationEvent.findOneAndUpdate(
    buildClaimFilter(event._id, delivery._id, now),
    {
      $set: {
        'deliveries.$[d].leaseUntil': leaseUntil,
        'deliveries.$[d].lockedBy': WORKER_ID,
      },
    },
    {
      arrayFilters: [{ 'd._id': delivery._id }],
      returnDocument: 'after',
    }
  );
  if (!claimed) {
    return { sent: false, failed: false, skipped: true };
  }
  const current = claimed.deliveries.find((d: any) => String(d._id) === String(delivery._id));
  if (!current) {
    return { sent: false, failed: false, skipped: true };
  }

  const outcome = await sendDelivery(claimed, current);
  const attempts = (current.attempts || 0) + 1;

  if (outcome.ok || outcome.skipped) {
    const status = outcome.skipped ? DeliveryStatus.SKIPPED : DeliveryStatus.SENT;
    await NotificationEvent.updateOne(
      { _id: event._id, 'deliveries._id': delivery._id },
      {
        $set: {
          'deliveries.$.status': status,
          'deliveries.$.attempts': attempts,
          'deliveries.$.lastError': outcome.skipped ? outcome.error?.slice(0, 950) : undefined,
          'deliveries.$.sentAt': outcome.ok ? new Date() : undefined,
          'deliveries.$.leaseUntil': null,
          'deliveries.$.lockedBy': null,
          ...(outcome.providerMessageId
            ? { 'deliveries.$.providerMessageId': outcome.providerMessageId }
            : {}),
          ...(outcome.target ? { 'deliveries.$.target': outcome.target } : {}),
        },
      }
    );
    return { sent: outcome.ok, failed: false, skipped: Boolean(outcome.skipped) };
  }

  const failure = computeDeliveryFailure(current.attempts || 0, new Date());
  await NotificationEvent.updateOne(
    { _id: event._id, 'deliveries._id': delivery._id },
    {
      $set: {
        'deliveries.$.status': failure.status,
        'deliveries.$.attempts': failure.attempts,
        'deliveries.$.nextAttemptAt': failure.nextAttemptAt,
        'deliveries.$.lastError': errorText(outcome.error || 'Delivery failed'),
        'deliveries.$.leaseUntil': null,
        'deliveries.$.lockedBy': null,
        ...(outcome.target ? { 'deliveries.$.target': outcome.target } : {}),
      },
    }
  );
  return { sent: false, failed: true, skipped: false };
};

export interface ProcessDueResult {
  processed: number;
  sent: number;
  failed: number;
  skipped: number;
}

/** Claim and process all due deliveries. Safe to run from multiple instances. */
export const processDueDeliveries = async (
  now: Date = new Date(),
  limit: number = 50
): Promise<ProcessDueResult> => {
  const result: ProcessDueResult = { processed: 0, sent: 0, failed: 0, skipped: 0 };

  const events = await NotificationEvent.find({
    deliveries: {
      $elemMatch: {
        status: { $in: [DeliveryStatus.PENDING, DeliveryStatus.FAILED] },
        nextAttemptAt: { $lte: now },
        $or: [
          { leaseUntil: { $exists: false } },
          { leaseUntil: null },
          { leaseUntil: { $lte: now } },
        ],
      },
    },
  })
    .sort({ createdAt: 1 })
    .limit(limit)
    .lean();

  for (const event of events as any[]) {
    const dueDeliveries = (event.deliveries || []).filter((delivery: any) =>
      isDeliveryDue(delivery, now)
    );
    for (const delivery of dueDeliveries) {
      const outcome = await processDelivery(event, delivery, now);
      if (outcome.skipped && !outcome.sent && !outcome.failed) continue;
      result.processed++;
      if (outcome.sent) result.sent++;
      else if (outcome.failed) result.failed++;
      else result.skipped++;
    }
  }

  return result;
};

let workerTimer: NodeJS.Timeout | null = null;

/** Run the outbox worker every 5 seconds (unref'd so tests exit cleanly). */
export const startOutboxWorker = (intervalMs: number = 5_000): NodeJS.Timeout => {
  if (workerTimer) return workerTimer;
  workerTimer = setInterval(() => {
    processDueDeliveries().catch((error) => {
      console.error('[notify/outbox] Worker tick failed:', error);
    });
  }, intervalMs);
  workerTimer.unref?.();
  return workerTimer;
};

export const stopOutboxWorker = (): void => {
  if (workerTimer) {
    clearInterval(workerTimer);
    workerTimer = null;
  }
};
