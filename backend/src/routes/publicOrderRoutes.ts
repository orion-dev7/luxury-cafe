import express from 'express';
import { createPublicOrder, getOrderById, submitFeedback, submitDraftOrder } from '../controllers/orderController';
import { validate } from '../middlewares/validate';
import { createPublicOrderSchema, submitDraftOrderSchema, submitFeedbackSchema } from '../validations';

const router = express.Router();

router.post('/', validate(createPublicOrderSchema), createPublicOrder);
router.post('/draft', validate(submitDraftOrderSchema), submitDraftOrder);
router.get('/:id', getOrderById);
router.post('/:id/feedback', validate(submitFeedbackSchema), submitFeedback);

export default router;
