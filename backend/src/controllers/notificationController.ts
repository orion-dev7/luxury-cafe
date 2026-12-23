import crypto from 'crypto';
import { Request, Response } from 'express';
import mongoose from 'mongoose';
import Notification from '../models/Notification';
import { NotificationType } from '../models/Notification';
import NotificationEvent, {
  DeliveryStatus,
  NotificationChannel,
} from '../models/NotificationEvent';
import PushSubscription from '../models/PushSubscription';
import TelegramPairing, {
  TelegramPairingPurpose,
} from '../models/TelegramPairing';
import Branch from '../models/Branch';
import { accessibleBranchIds } from '../middlewares/authMiddleware';
import { UserRole } from '../models/User';
import { createNotification } from '../utils/notification';
import { getConnectedClientCount } from './sseController';
import { channelLabel } from '../services/notify/matrix';
import {
  getSmsProvider,
  smsStatus,
} from '../services/notify/sms';
import {
  getVapidPublicKey,
  isPushConfigured,
} from '../services/notify/push';
import {
  getTelegramBotUsername,
  isTelegramConfigured,
} from '../services/notify/telegram';
import {
  processDelivery,
  processDueDeliveries,
  resolveBranchGroupChatId,
  resolveOwnerChatIds,
} from '../services/notify/worker';
import { env } from '../config/env';

const buildFilter = async (req: Request): Promise<Record<string, any>> => {
  const branchFilter = req.branchId
    ? req.branchId
    : { $in: await accessibleBranchIds(req.user!) };

  return {
    branchId: branchFilter,
    $or: [{ userId: req.user!._id }, { userId: null }],
  };
};

const branchScope = async (req: Request): Promise<mongoose.Types.ObjectId | { $in: mongoose.Types.ObjectId[] }> => {
  if (req.branchId) return req.branchId;
  return { $in: await accessibleBranchIds(req.user!) };
};

const isValidId = (value: unknown): value is string =>
  typeof value === 'string' && mongoose.Types.ObjectId.isValid(value);

const VALID_CHANNELS = Object.values(NotificationChannel) as string[];

// @desc    In-app notifications for the logged-in user + their branches
// @route   GET /api/admin/notifications
// @access  Private
export const getNotifications = async (req: Request, res: Response) => {
  try {
    const { limit = '30', unreadOnly = 'false', type } = req.query as Record<string, string>;
    const pageSize = Math.min(100, Math.max(1, parseInt(limit, 10) || 30));

    const filter = await buildFilter(req);
    if (unreadOnly === 'true') filter.isRead = false;
    if (type) filter.type = type;

    const [notifications, totalCount, unreadCount] = await Promise.all([
      Notification.find(filter).sort({ createdAt: -1 }).limit(pageSize),
      Notification.countDocuments(filter),
      Notification.countDocuments({ ...filter, isRead: false }),
    ]);

    res.status(200).json({
      success: true,
      data: notifications,
      totalCount,
      unreadCount,
      pageSize,
    });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Notification channel status (Telegram, SMS, Web Push, SSE)
// @route   GET /api/admin/notifications/status
// @access  Private
export const getNotificationStatus = async (req: Request, res: Response) => {
  try {
    const [ownerChatIds, branchGroupId, activeSubscriptions, mySubscriptions] =
      await Promise.all([
        resolveOwnerChatIds(),
        req.branchId ? resolveBranchGroupChatId(req.branchId) : Promise.resolve(null),
        PushSubscription.countDocuments({ isActive: true }),
        PushSubscription.countDocuments({
          userId: req.user!._id,
          isActive: true,
        }),
      ]);

    const sms = smsStatus();
    const provider = getSmsProvider();
    const telegramConfigured = isTelegramConfigured();
    const botUsername = telegramConfigured ? await getTelegramBotUsername() : null;

    res.status(200).json({
      success: true,
      data: {
        branchId: req.branchId ? String(req.branchId) : null,
        orderTimezone: env.ORDER_TIMEZONE,
        telegram: {
          configured: telegramConfigured,
          webhookSecretConfigured: Boolean(env.TELEGRAM_WEBHOOK_SECRET),
          botUsername,
          ownerPaired: ownerChatIds.length > 0,
          ownerChatCount: ownerChatIds.length,
          branchGroupPaired: Boolean(branchGroupId),
          branchGroupId: branchGroupId || null,
        },
        sms: {
          provider: sms.provider,
          configured: provider.isConfigured(),
          senderId: sms.senderId,
        },
        push: {
          configured: isPushConfigured(),
          publicKey: getVapidPublicKey() || null,
          activeSubscriptions,
          mySubscriptions,
        },
        sse: {
          connectedClients: getConnectedClientCount(),
        },
      },
    });
  } catch (error) {
    console.error('Notification status error:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Recent outbox events with per-channel deliveries
// @route   GET /api/admin/notifications/events
// @access  Private
export const getNotificationEvents = async (req: Request, res: Response) => {
  try {
    const {
      limit = '50',
      type,
      channel,
      status,
    } = req.query as Record<string, string>;
    const pageSize = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));

    const filter: Record<string, any> = {
      branchId: await branchScope(req),
    };
    if (type) filter.type = type;
    if (channel || status) {
      const elem: Record<string, any> = {};
      if (channel) {
        if (!VALID_CHANNELS.includes(channel)) {
          return res.status(400).json({ success: false, message: 'Invalid channel' });
        }
        elem.channel = channel;
      }
      if (status) elem.status = status;
      filter.deliveries = { $elemMatch: elem };
    }

    const [events, totalCount] = await Promise.all([
      NotificationEvent.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .limit(pageSize)
        .lean(),
      NotificationEvent.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: {
        events,
        totalCount,
      },
    });
  } catch (error) {
    console.error('Notification events error:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Retry a failed/dead/skipped delivery
// @route   POST /api/admin/notifications/events/:eventId/deliveries/:deliveryId/retry
// @access  Private
export const retryNotificationDelivery = async (req: Request, res: Response) => {
  try {
    const { eventId, deliveryId } = req.params;
    if (!isValidId(eventId) || !isValidId(deliveryId)) {
      return res.status(404).json({ success: false, message: 'Delivery not found' });
    }

    const event = await NotificationEvent.findOne({
      _id: eventId,
      branchId: await branchScope(req),
    });
    if (!event) {
      return res.status(404).json({ success: false, message: 'Notification event not found' });
    }
    const delivery = event.deliveries.find(
      (d: any) => String(d._id) === String(deliveryId)
    );
    if (!delivery) {
      return res.status(404).json({ success: false, message: 'Delivery not found' });
    }
    if (delivery.status === DeliveryStatus.SENT) {
      return res.status(409).json({ success: false, message: 'Delivery was already sent' });
    }
    if (delivery.status === DeliveryStatus.PENDING) {
      return res
        .status(409)
        .json({ success: false, message: 'Delivery is already queued' });
    }

    const now = new Date();
    await NotificationEvent.updateOne(
      { _id: event._id, 'deliveries._id': delivery._id },
      {
        $set: {
          'deliveries.$.status': DeliveryStatus.PENDING,
          'deliveries.$.attempts': 0,
          'deliveries.$.nextAttemptAt': now,
        },
        $unset: {
          'deliveries.$.leaseUntil': '',
          'deliveries.$.lockedBy': '',
          'deliveries.$.lastError': '',
          'deliveries.$.sentAt': '',
          'deliveries.$.deliveredAt': '',
          'deliveries.$.dlrStatus': '',
        },
      }
    );

    const fresh = await NotificationEvent.findById(event._id);
    const freshDelivery = fresh?.deliveries.find(
      (d: any) => String(d._id) === String(deliveryId)
    );
    if (!fresh || !freshDelivery) {
      return res.status(404).json({ success: false, message: 'Delivery not found' });
    }

    const outcome = await processDelivery(fresh, freshDelivery, now);
    const updated = await NotificationEvent.findById(event._id).lean();

    res.status(200).json({
      success: true,
      data: { event: updated, outcome },
    });
  } catch (error) {
    console.error('Retry notification delivery error:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Send a test notification through selected channel(s)
// @route   POST /api/admin/notifications/test
// @access  Private
export const sendTestNotification = async (req: Request, res: Response) => {
  try {
    if (!req.branchId) {
      return res
        .status(400)
        .json({ success: false, message: 'Select a branch before sending a test' });
    }

    const body = req.body || {};
    const rawChannels: unknown[] = Array.isArray(body.channels)
      ? body.channels
      : body.channel
        ? [body.channel]
        : [];
    if (rawChannels.length === 0) {
      return res
        .status(400)
        .json({ success: false, message: 'Select at least one channel' });
    }
    const invalid = rawChannels.find(
      (channel) => typeof channel !== 'string' || !VALID_CHANNELS.includes(channel)
    );
    if (invalid) {
      return res
        .status(400)
        .json({ success: false, message: 'Invalid notification channel' });
    }
    const channels = [...new Set(rawChannels)] as NotificationChannel[];

    const branch: any = await Branch.findById(req.branchId).select('name').lean();
    const phone =
      typeof body.phone === 'string' && body.phone.trim()
        ? body.phone.trim().slice(0, 30)
        : undefined;
    const message =
      typeof body.message === 'string' && body.message.trim()
        ? body.message.trim().slice(0, 200)
        : `Test notification from ${branch?.name || 'Luxury Café'}`;

    const dedupeKey = `TEST:${String(req.branchId)}:${Date.now()}:${crypto
      .randomBytes(4)
      .toString('hex')}`;

    await createNotification({
      branchId: req.branchId,
      type: NotificationType.SYSTEM,
      title: 'Test notification',
      message,
      data: {
        branchName: branch?.name,
        customerPhone: phone,
        language:
          body.language === 'am' ? 'am' : body.language === 'om' ? 'om' : 'en',
        test: true,
        channels,
        channelLabels: channels.map(channelLabel),
      },
      dedupeKey,
      channels,
    });

    // Try the non-SSE channels immediately so the admin gets fast feedback.
    await processDueDeliveries(new Date(), 20).catch(() => undefined);
    const event = await NotificationEvent.findOne({ dedupeKey }).lean();

    res.status(200).json({ success: true, data: { event } });
  } catch (error) {
    console.error('Send test notification error:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Generate a Telegram pairing code (owner DM or branch group)
// @route   POST /api/admin/notifications/telegram/pairing
// @access  Private
export const createTelegramPairing = async (req: Request, res: Response) => {
  try {
    const purposeRaw = String(req.body?.purpose || '').toUpperCase();
    const purpose =
      purposeRaw === TelegramPairingPurpose.BRANCH
        ? TelegramPairingPurpose.BRANCH
        : purposeRaw === TelegramPairingPurpose.OWNER
          ? TelegramPairingPurpose.OWNER
          : null;
    if (!purpose) {
      return res
        .status(400)
        .json({ success: false, message: 'Purpose must be OWNER or BRANCH' });
    }

    if (purpose === TelegramPairingPurpose.OWNER && req.user!.role !== UserRole.OWNER) {
      return res
        .status(403)
        .json({ success: false, message: 'Only the owner can pair the owner chat' });
    }
    if (purpose === TelegramPairingPurpose.BRANCH && !req.branchId) {
      return res
        .status(400)
        .json({ success: false, message: 'Select a branch to pair its Telegram group' });
    }

    let code = '';
    for (let attempt = 0; attempt < 5; attempt++) {
      const candidate = crypto.randomBytes(4).toString('hex').toUpperCase();
      const exists = await TelegramPairing.exists({ code: candidate });
      if (!exists) {
        code = candidate;
        break;
      }
    }
    if (!code) {
      return res
        .status(500)
        .json({ success: false, message: 'Could not generate a pairing code' });
    }

    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    await TelegramPairing.create({
      code,
      purpose,
      userId: purpose === TelegramPairingPurpose.OWNER ? req.user!._id : undefined,
      branchId: purpose === TelegramPairingPurpose.BRANCH ? req.branchId : undefined,
      expiresAt,
    });

    const botUsername = await getTelegramBotUsername();
    res.status(200).json({
      success: true,
      data: {
        code,
        purpose,
        expiresAt: expiresAt.toISOString(),
        botUsername,
        deepLink: botUsername
          ? `https://t.me/${botUsername}?start=${code}`
          : null,
        command: `/start ${code}`,
      },
    });
  } catch (error) {
    console.error('Create Telegram pairing error:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Web Push public config + subscription counts
// @route   GET /api/admin/notifications/push/config
// @access  Private
export const getPushConfig = async (req: Request, res: Response) => {
  try {
    const [activeSubscriptions, mySubscriptions] = await Promise.all([
      PushSubscription.countDocuments({ isActive: true }),
      PushSubscription.countDocuments({
        userId: req.user!._id,
        isActive: true,
      }),
    ]);
    res.status(200).json({
      success: true,
      data: {
        configured: isPushConfigured(),
        publicKey: getVapidPublicKey() || null,
        activeSubscriptions,
        mySubscriptions,
      },
    });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Register/update this device's Web Push subscription
// @route   POST /api/admin/notifications/push/subscribe
// @access  Private
export const subscribePush = async (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const endpoint = typeof body.endpoint === 'string' ? body.endpoint.trim() : '';
    const p256dh = typeof body.keys?.p256dh === 'string' ? body.keys.p256dh.trim() : '';
    const auth = typeof body.keys?.auth === 'string' ? body.keys.auth.trim() : '';

    if (!/^https?:\/\//i.test(endpoint) || endpoint.length > 2000) {
      return res
        .status(400)
        .json({ success: false, message: 'Invalid push subscription endpoint' });
    }
    if (!p256dh || !auth) {
      return res
        .status(400)
        .json({ success: false, message: 'Push subscription keys are required' });
    }

    const subscription = await PushSubscription.findOneAndUpdate(
      { endpoint },
      {
        $set: {
          userId: req.user!._id,
          keys: { p256dh, auth },
          userAgent:
            typeof body.userAgent === 'string'
              ? body.userAgent.slice(0, 300)
              : typeof req.headers['user-agent'] === 'string'
                ? req.headers['user-agent'].slice(0, 300)
                : undefined,
          isActive: true,
          failureCount: 0,
          lastSeenAt: new Date(),
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    res.status(200).json({
      success: true,
      data: {
        id: subscription._id,
        endpoint: subscription.endpoint,
        isActive: subscription.isActive,
      },
    });
  } catch (error) {
    console.error('Push subscribe error:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Remove this device's Web Push subscription
// @route   POST /api/admin/notifications/push/unsubscribe
// @access  Private
export const unsubscribePush = async (req: Request, res: Response) => {
  try {
    const endpoint =
      typeof req.body?.endpoint === 'string' ? req.body.endpoint.trim() : '';
    if (!endpoint) {
      return res
        .status(400)
        .json({ success: false, message: 'Endpoint is required' });
    }
    const result = await PushSubscription.deleteOne({
      endpoint,
      userId: req.user!._id,
    });
    res.status(200).json({
      success: true,
      data: { removed: result.deletedCount ?? 0 },
    });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Mark one notification read
// @route   PATCH /api/admin/notifications/:id/read
// @access  Private
export const markNotificationRead = async (req: Request, res: Response) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, ...(await buildFilter(req)) },
      { isRead: true, readAt: new Date() },
      { new: true }
    );

    if (!notification) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }

    res.status(200).json({ success: true, data: notification });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Mark all visible notifications read
// @route   PATCH /api/admin/notifications/read-all
// @access  Private
export const markAllNotificationsRead = async (req: Request, res: Response) => {
  try {
    const filter = { ...(await buildFilter(req)), isRead: false };
    const result = await Notification.updateMany(filter, { isRead: true, readAt: new Date() });
    res.status(200).json({ success: true, data: { modified: result.modifiedCount } });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};
