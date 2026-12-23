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

const startServer = async () => {
  if (env.NODE_ENV === 'production' && env.JWT_SECRET === 'dev-secret-do-not-use-in-prod') {
    console.warn('[server] WARNING: using the default JWT_SECRET in production');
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
