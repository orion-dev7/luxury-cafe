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
  requestPaymentProof,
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
  requestProofSchema,
  refundPaymentSchema,
  recordCashPaymentSchema,
  adminOrdersQuerySchema,
  idParamSchema,
} from '../validations';

const router = Router();

router.use(protect, authorize(...ORDER_ADMIN_ROLES), scopeToBranch);

router.get('/today', getTodayOrders);
router.get('/', validate(adminOrdersQuerySchema, 'query'), getOrders);
router.get('/:id', validate(idParamSchema('id'), 'params'), getOrder);
router.post('/:id/mark-paid', validate(idParamSchema('id'), 'params'), devMarkOrderPaid);
router.post(
  '/:id/record-cash',
  validate(idParamSchema('id'), 'params'),
  validate(recordCashPaymentSchema),
  recordCashPayment
);
router.patch(
  '/:id/status',
  validate(idParamSchema('id'), 'params'),
  validate(updateOrderStatusSchema),
  updateOrderStatus
);
router.post(
  '/:id/cancel',
  validate(idParamSchema('id'), 'params'),
  validate(cancelOrderSchema),
  cancelOrder
);
// Plan-compatible aliases; the admin UI uses /api/admin/payments/:orderId/*.
router.post(
  '/:orderId/payment/approve',
  validate(idParamSchema('orderId'), 'params'),
  validate(approvePaymentSchema),
  approvePayment
);
router.post(
  '/:orderId/payment/reject',
  validate(idParamSchema('orderId'), 'params'),
  validate(rejectPaymentSchema),
  rejectPayment
);
router.post(
  '/:orderId/payment/request-proof',
  validate(idParamSchema('orderId'), 'params'),
  validate(requestProofSchema),
  requestPaymentProof
);
router.post(
  '/:orderId/payment/refund',
  validate(idParamSchema('orderId'), 'params'),
  validate(refundPaymentSchema),
  refundPayment
);

export default router;
