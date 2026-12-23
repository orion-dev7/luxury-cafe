import dotenv from 'dotenv';
// Load env vars
dotenv.config();

import app from './app';
import connectDB from './config/db';
import { env } from './config/env';
import { expireStaleOrders, startOrderExpiryJob } from './jobs/orderExpiry';
import { startVerificationPoller } from './jobs/verificationPoller';
import { startDailySummaryJob } from './jobs/dailySummary';
import {
  processDueDeliveries,
  startOutboxWorker,
} from './services/notify/worker';

const PORT = env.PORT;

const isWeakJwtSecret = (secret: string): boolean => {
  const normalized = secret.trim().toLowerCase();
  if (normalized.length < 32) return true;
  if (
    normalized === 'dev-secret-do-not-use-in-prod' ||
    normalized === 'secret' ||
    normalized === 'jwt-secret' ||
    normalized === 'change-me' ||
    normalized === 'changeme' ||
    normalized === 'change-me-to-a-long-random-string'
  ) {
    return true;
  }
  return /change-me|dev-secret|do-not-use/.test(normalized);
};

const startServer = async () => {
  if (env.NODE_ENV === 'production') {
    if (isWeakJwtSecret(env.JWT_SECRET)) {
      console.error(
        '[server] JWT_SECRET is missing, too short (<32 chars) or a placeholder. Refusing to start in production.'
      );
      process.exit(1);
    }
    if (!env.CORS_ORIGINS.trim()) {
      console.warn(
        '[server] WARNING: CORS_ORIGINS is empty in production — all origins are allowed. Set the comma-separated allowlist.'
      );
    }
  }

  await connectDB();

  // Expire unpaid orders whose payment window has elapsed (also runs lazily on
  // public order reads and before any payment is approved).
  expireStaleOrders().catch((error) => {
    console.error('[jobs/orderExpiry] Initial sweep failed:', error);
  });
  startOrderExpiryJob();
  startVerificationPoller();

  // Notification outbox worker (retry with backoff + dead-letter) and the
  // daily 21:00 owner summary.
  processDueDeliveries().catch((error) => {
    console.error('[notify/outbox] Initial sweep failed:', error);
  });
  startOutboxWorker();
  startDailySummaryJob();

  app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT} (${env.NODE_ENV})`);
  });
};

startServer();
