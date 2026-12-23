import { z } from 'zod';
import { NotificationType } from '../models/Notification';
import {
  DeliveryStatus,
  NotificationChannel,
} from '../models/NotificationEvent';
import { mongoId } from './auth.schema';
import {
  optionalPhoneSchema,
  optionalTrimmedString,
} from './common.schema';

const limitQuery = z.coerce.number().int().min(1).max(100).optional();

export const notificationListQuerySchema = z.object({
  limit: limitQuery,
  unreadOnly: z.enum(['true', 'false']).optional(),
  type: z.nativeEnum(NotificationType).optional(),
});

export const notificationEventsQuerySchema = z.object({
  limit: limitQuery,
  type: z.nativeEnum(NotificationType).optional(),
  channel: z.nativeEnum(NotificationChannel).optional(),
  status: z.nativeEnum(DeliveryStatus).optional(),
});

export const retryDeliveryParamsSchema = z.object({
  eventId: mongoId,
  deliveryId: mongoId,
});

export const markNotificationReadParamSchema = z.object({
  id: mongoId,
});

const channelEnum = z.nativeEnum(NotificationChannel);

export const sendTestNotificationSchema = z
  .object({
    channel: channelEnum.optional(),
    channels: z.array(channelEnum).min(1).max(5).optional(),
    phone: optionalPhoneSchema,
    message: optionalTrimmedString(200),
    language: z.enum(['en', 'am', 'om']).optional(),
  })
  .refine((data) => Boolean(data.channel || data.channels?.length), {
    message: 'Select at least one channel',
    path: ['channel'],
  });

export const telegramPairingSchema = z.object({
  purpose: z
    .string()
    .trim()
    .transform((value) => value.toUpperCase())
    .pipe(z.enum(['OWNER', 'BRANCH'])),
});

export const pushSubscribeSchema = z.object({
  endpoint: z
    .string()
    .trim()
    .min(1, 'Push subscription endpoint is required')
    .max(2000)
    .regex(/^https?:\/\//i, 'Invalid push subscription endpoint'),
  keys: z.object({
    p256dh: z.string().trim().min(1, 'Push subscription keys are required').max(500),
    auth: z.string().trim().min(1, 'Push subscription keys are required').max(500),
  }),
  userAgent: optionalTrimmedString(300),
});

export const pushUnsubscribeSchema = z.object({
  endpoint: z
    .string()
    .trim()
    .min(1, 'Endpoint is required')
    .max(2000)
    .regex(/^https?:\/\//i, 'Invalid push subscription endpoint'),
});

/** `GET /api/admin/events?ticket=...&lastEventId=...` */
export const sseQuerySchema = z.object({
  ticket: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z.string().trim().max(500).optional()
  ),
  lastEventId: optionalTrimmedString(100),
});
