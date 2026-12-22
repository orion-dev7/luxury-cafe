import express from 'express';
import {
  createPublicOrder,
  quotePublicOrder,
  getPublicOrder,
} from '../controllers/orderController';
import { validate } from '../middlewares/validate';
import { createPublicOrderSchema, quotePublicOrderSchema } from '../validations';

const router = express.Router();

router.post('/quote', validate(quotePublicOrderSchema), quotePublicOrder);
router.post('/', validate(createPublicOrderSchema), createPublicOrder);
router.get('/:token', getPublicOrder);

export default router;
