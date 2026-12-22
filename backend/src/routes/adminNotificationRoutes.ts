import { Router } from 'express';
import {
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from '../controllers/notificationController';
import { protect, scopeToBranch } from '../middlewares/authMiddleware';

const router = Router();

router.use(protect, scopeToBranch);

router.route('/').get(getNotifications);

router.patch('/read-all', markAllNotificationsRead);
router.patch('/:id/read', markNotificationRead);

export default router;
