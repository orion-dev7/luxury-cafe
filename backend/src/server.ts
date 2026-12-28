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
import { validateProductionConfig } from './config/startupChecks';

const PORT = env.PORT;

const startServer = async () => {
  const configErrors = validateProductionConfig(env);
  if (configErrors.length > 0) {
    for (const message of configErrors) {
      console.error(`[server] ${message}`);
    }
    console.error('[server] Refusing to start with invalid production configuration.');
    process.exit(1);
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
