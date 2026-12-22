import { Router } from 'express';
import {
  getPayments,
  approvePayment,
  rejectPayment,
  refundPayment,
} from '../controllers/paymentController';
import { protect, authorize, scopeToBranch } from '../middlewares/authMiddleware';
import { ORDER_ADMIN_ROLES } from '../config/permissions';

const router = Router();

router.use(protect, authorize(...ORDER_ADMIN_ROLES), scopeToBranch);

router.get('/', getPayments);
router.post('/:orderId/approve', approvePayment);
router.post('/:orderId/reject', rejectPayment);
router.post('/:orderId/refund', refundPayment);

export default router;
