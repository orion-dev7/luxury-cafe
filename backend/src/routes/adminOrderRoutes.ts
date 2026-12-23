import { Router } from 'express';
import {
  getOrders,
  getTodayOrders,
  getOrder,
  updateOrderStatus,
  cancelOrder,
  devMarkOrderPaid,
} from '../controllers/orderController';
import {
  approvePayment,
  rejectPayment,
  refundPayment,
  recordCashPayment,
} from '../controllers/paymentController';
import { protect, authorize, scopeToBranch } from '../middlewares/authMiddleware';
import { validate } from '../middlewares/validate';
import { ORDER_ADMIN_ROLES } from '../config/permissions';
import {
  updateOrderStatusSchema,
  cancelOrderSchema,
  approvePaymentSchema,
  rejectPaymentSchema,
  refundPaymentSchema,
  recordCashPaymentSchema,
} from '../validations';

const router = Router();

router.use(protect, authorize(...ORDER_ADMIN_ROLES), scopeToBranch);

router.get('/today', getTodayOrders);
router.get('/', getOrders);
router.get('/:id', getOrder);
router.post('/:id/mark-paid', devMarkOrderPaid);
router.post('/:id/record-cash', validate(recordCashPaymentSchema), recordCashPayment);
router.patch('/:id/status', validate(updateOrderStatusSchema), updateOrderStatus);
router.post('/:id/cancel', validate(cancelOrderSchema), cancelOrder);
// Plan-compatible aliases; the admin UI uses /api/admin/payments/:orderId/*.
router.post(
  '/:orderId/payment/approve',
  validate(approvePaymentSchema),
  approvePayment
);
router.post(
  '/:orderId/payment/reject',
  validate(rejectPaymentSchema),
  rejectPayment
);
router.post(
  '/:orderId/payment/refund',
  validate(refundPaymentSchema),
  refundPayment
);

export default router;
