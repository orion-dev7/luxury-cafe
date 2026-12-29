import { Router } from 'express';
import {
  getPayments,
  getPaymentsSummary,
  approvePayment,
  rejectPayment,
  requestPaymentProof,
  reopenExpiredOrder,
  refundPayment,
  recordCashPayment,
} from '../controllers/paymentController';
import { protect, authorize, scopeToBranch } from '../middlewares/authMiddleware';
import { validate } from '../middlewares/validate';
import { ORDER_ADMIN_ROLES } from '../config/permissions';
import {
  approvePaymentSchema,
  rejectPaymentSchema,
  requestProofSchema,
  reopenExpiredOrderSchema,
  refundPaymentSchema,
  recordCashPaymentSchema,
  idParamSchema,
} from '../validations';

const router = Router();

router.use(protect, authorize(...ORDER_ADMIN_ROLES), scopeToBranch);

router.get('/summary', getPaymentsSummary);
router.get('/', getPayments);
router.post(
  '/:orderId/approve',
  validate(idParamSchema('orderId'), 'params'),
  validate(approvePaymentSchema),
  approvePayment
);
router.post(
  '/:orderId/reject',
  validate(idParamSchema('orderId'), 'params'),
  validate(rejectPaymentSchema),
  rejectPayment
);
router.post(
  '/:orderId/request-proof',
  validate(idParamSchema('orderId'), 'params'),
  validate(requestProofSchema),
  requestPaymentProof
);
router.post(
  '/:orderId/reopen',
  validate(idParamSchema('orderId'), 'params'),
  validate(reopenExpiredOrderSchema),
  reopenExpiredOrder
);
router.post(
  '/:orderId/refund',
  validate(idParamSchema('orderId'), 'params'),
  validate(refundPaymentSchema),
  refundPayment
);
router.post(
  '/:orderId/cash',
  validate(idParamSchema('orderId'), 'params'),
  validate(recordCashPaymentSchema),
  recordCashPayment
);

export default router;
