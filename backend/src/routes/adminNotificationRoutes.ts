import { Router } from 'express';
import {
  getNotifications,
  getNotificationStatus,
  getNotificationEvents,
  retryNotificationDelivery,
  sendTestNotification,
  createTelegramPairing,
  getPushConfig,
  subscribePush,
  unsubscribePush,
  markNotificationRead,
  markAllNotificationsRead,
} from '../controllers/notificationController';
import { protect, scopeToBranch } from '../middlewares/authMiddleware';
import { validate } from '../middlewares/validate';
import {
  notificationListQuerySchema,
  notificationEventsQuerySchema,
  retryDeliveryParamsSchema,
  markNotificationReadParamSchema,
  sendTestNotificationSchema,
  telegramPairingSchema,
  pushSubscribeSchema,
  pushUnsubscribeSchema,
} from '../validations';

const router = Router();

router.use(protect, scopeToBranch);

router.route('/').get(validate(notificationListQuerySchema, 'query'), getNotifications);

router.get('/status', getNotificationStatus);
router.get(
  '/events',
  validate(notificationEventsQuerySchema, 'query'),
  getNotificationEvents
);
router.post('/test', validate(sendTestNotificationSchema), sendTestNotification);
router.post(
  '/events/:eventId/deliveries/:deliveryId/retry',
  validate(retryDeliveryParamsSchema, 'params'),
  retryNotificationDelivery
);
router.post(
  '/telegram/pairing',
  validate(telegramPairingSchema),
  createTelegramPairing
);
router.get('/push/config', getPushConfig);
router.post('/push/subscribe', validate(pushSubscribeSchema), subscribePush);
router.post('/push/unsubscribe', validate(pushUnsubscribeSchema), unsubscribePush);

router.patch('/read-all', markAllNotificationsRead);
router.patch(
  '/:id/read',
  validate(markNotificationReadParamSchema, 'params'),
  markNotificationRead
);

export default router;
