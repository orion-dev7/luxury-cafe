import express from 'express';
import { verifyEtWebhook } from '../controllers/webhookController';
import {
  afromessageWebhook,
  telegramWebhook,
} from '../controllers/telegramController';

const router = express.Router();

router.post('/verify-et', verifyEtWebhook);
router.post('/telegram', telegramWebhook);
router.post('/afromessage', afromessageWebhook);

export default router;
