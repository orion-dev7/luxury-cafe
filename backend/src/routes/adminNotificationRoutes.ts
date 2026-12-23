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

const router = Router();

router.use(protect, scopeToBranch);

router.route('/').get(getNotifications);

router.get('/status', getNotificationStatus);
router.get('/events', getNotificationEvents);
router.post('/test', sendTestNotification);
router.post(
  '/events/:eventId/deliveries/:deliveryId/retry',
  retryNotificationDelivery
);
router.post('/telegram/pairing', createTelegramPairing);
router.get('/push/config', getPushConfig);
router.post('/push/subscribe', subscribePush);
router.post('/push/unsubscribe', unsubscribePush);

router.patch('/read-all', markAllNotificationsRead);
router.patch('/:id/read', markNotificationRead);

export default router;
