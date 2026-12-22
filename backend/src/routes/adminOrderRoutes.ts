import { Router } from 'express';
import {
  getOrders,
  getTodayOrders,
  getOrder,
  updateOrderStatus,
  cancelOrder,
  devMarkOrderPaid,
} from '../controllers/orderController';
import { protect, authorize, scopeToBranch } from '../middlewares/authMiddleware';
import { validate } from '../middlewares/validate';
import { ORDER_ADMIN_ROLES } from '../config/permissions';
import { updateOrderStatusSchema, cancelOrderSchema } from '../validations';

const router = Router();

router.use(protect, authorize(...ORDER_ADMIN_ROLES), scopeToBranch);

router.get('/today', getTodayOrders);
router.get('/', getOrders);
router.get('/:id', getOrder);
router.post('/:id/mark-paid', devMarkOrderPaid);
router.patch('/:id/status', validate(updateOrderStatusSchema), updateOrderStatus);
router.post('/:id/cancel', validate(cancelOrderSchema), cancelOrder);

export default router;
