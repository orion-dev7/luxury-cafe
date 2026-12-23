import { Router } from 'express';
import {
  getPayments,
  getPaymentsSummary,
  approvePayment,
  rejectPayment,
  refundPayment,
  recordCashPayment,
} from '../controllers/paymentController';
import { protect, authorize, scopeToBranch } from '../middlewares/authMiddleware';
import { validate } from '../middlewares/validate';
import { ORDER_ADMIN_ROLES } from '../config/permissions';
import {
  approvePaymentSchema,
  rejectPaymentSchema,
  refundPaymentSchema,
  recordCashPaymentSchema,
} from '../validations';

const router = Router();

router.use(protect, authorize(...ORDER_ADMIN_ROLES), scopeToBranch);

router.get('/summary', getPaymentsSummary);
router.get('/', getPayments);
router.post('/:orderId/approve', validate(approvePaymentSchema), approvePayment);
router.post('/:orderId/reject', validate(rejectPaymentSchema), rejectPayment);
router.post('/:orderId/refund', validate(refundPaymentSchema), refundPayment);
router.post('/:orderId/cash', validate(recordCashPaymentSchema), recordCashPayment);

export default router;
