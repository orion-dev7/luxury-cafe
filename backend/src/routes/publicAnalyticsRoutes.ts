import express from 'express';
import { trackEvent } from '../controllers/analyticsController';
import { validate } from '../middlewares/validate';
import { trackEventSchema } from '../validations';

const router = express.Router();

router.post('/event', validate(trackEventSchema), trackEvent);

export default router;
