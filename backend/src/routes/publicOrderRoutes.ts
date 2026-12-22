import express from 'express';
import { createPublicOrder, getPublicOrder } from '../controllers/orderController';
import { validate } from '../middlewares/validate';
import { createPublicOrderSchema } from '../validations';

const router = express.Router();

router.post('/', validate(createPublicOrderSchema), createPublicOrder);
router.get('/:token', getPublicOrder);

export default router;
