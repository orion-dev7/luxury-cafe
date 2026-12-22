import express from 'express';
import {
  createPublicOrder,
  quotePublicOrder,
  getPublicOrder,
} from '../controllers/orderController';
import { submitPublicPayment } from '../controllers/paymentController';
import { validate } from '../middlewares/validate';
import paymentUpload from '../middlewares/paymentUpload';
import { paymentSubmitLimiter } from '../config/rateLimit';
import {
  createPublicOrderSchema,
  quotePublicOrderSchema,
  submitPaymentSchema,
} from '../validations';

const router = express.Router();

router.post('/quote', validate(quotePublicOrderSchema), quotePublicOrder);
router.post('/', validate(createPublicOrderSchema), createPublicOrder);
router.post(
  '/:token/payment',
  paymentSubmitLimiter,
  paymentUpload.single('screenshot'),
  validate(submitPaymentSchema),
  submitPublicPayment
);
router.get('/:token', getPublicOrder);

export default router;
