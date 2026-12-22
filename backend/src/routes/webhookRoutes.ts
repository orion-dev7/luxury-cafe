import express from 'express';
import { verifyEtWebhook } from '../controllers/webhookController';

const router = express.Router();

router.post('/verify-et', verifyEtWebhook);

export default router;
