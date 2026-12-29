import express from 'express';
import {
  createPublicOrder,
  quotePublicOrder,
  getPublicOrder,
  requestCancelPublicOrder,
  withdrawCancelPublicOrder,
} from '../controllers/orderController';
import { submitPublicPayment } from '../controllers/paymentController';
import { validate } from '../middlewares/validate';
import paymentUpload from '../middlewares/paymentUpload';
import {
  orderCreateLimiter,
  paymentSubmitLimiter,
  screenshotUploadLimiter,
  trackingLookupLimiter,
  cancelRequestLimiter,
} from '../config/rateLimit';
import {
  createPublicOrderSchema,
  quotePublicOrderSchema,
  submitPaymentSchema,
  publicOrderTokenParamSchema,
  cancelRequestSchema,
} from '../validations';

const router = express.Router();

router.post(
  '/quote',
  orderCreateLimiter,
  validate(quotePublicOrderSchema),
  quotePublicOrder
);
router.post(
  '/',
  orderCreateLimiter,
  validate(createPublicOrderSchema),
  createPublicOrder
);
router.post(
  '/:token/payment',
  screenshotUploadLimiter,
  paymentSubmitLimiter,
  validate(publicOrderTokenParamSchema, 'params'),
  paymentUpload.single('screenshot'),
  validate(submitPaymentSchema),
  submitPublicPayment
);
router.post(
  '/:token/cancel-request',
  cancelRequestLimiter,
  validate(publicOrderTokenParamSchema, 'params'),
  validate(cancelRequestSchema),
  requestCancelPublicOrder
);
router.post(
  '/:token/cancel-request/withdraw',
  cancelRequestLimiter,
  validate(publicOrderTokenParamSchema, 'params'),
  withdrawCancelPublicOrder
);
router.get(
  '/:token',
  trackingLookupLimiter,
  validate(publicOrderTokenParamSchema, 'params'),
  getPublicOrder
);

export default router;
