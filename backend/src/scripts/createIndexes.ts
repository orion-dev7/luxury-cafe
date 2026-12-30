/**
 * Create declared MongoDB indexes for the kept models.
 *
 * Mongoose does NOT auto-create indexes when `autoIndex: false` (production),
 * so run this once (idempotent, additive, safe to repeat):
 *
 *   npm run db:indexes
 */
import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

import '../models/Branch';
import '../models/User';
import '../models/Category';
import '../models/Food';
import '../models/Order';
import '../models/OrderItem';
import '../models/Notification';
import '../models/NotificationEvent';
import '../models/PushSubscription';
import '../models/TelegramPairing';
import '../models/PaymentAttempt';
import '../models/WebhookEvent';

async function createIndexes(): Promise<void> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('MONGODB_URI is not set. Aborting.');
    process.exit(1);
  }

  await mongoose.connect(uri, { autoIndex: false });
  console.log(
    `Connected to database "${mongoose.connection.name}". Syncing indexes…`
  );

  const modelNames = [
    'Branch',
    'User',
    'Category',
    'Food',
    'Order',
    'OrderItem',
    'Notification',
    'NotificationEvent',
    'PushSubscription',
    'TelegramPairing',
    'PaymentAttempt',
    'WebhookEvent',
  ];
  for (const name of modelNames) {
    const model = mongoose.models[name];
    if (!model) {
      console.warn(`  ! model "${name}" not registered — skipping`);
      continue;
    }
    await model.createIndexes();
    const actual = await model.collection.getIndexes();
    const names = Object.keys(actual).filter((indexName) => indexName !== '_id_');
    console.log(`  ${model.collection.name}: ${names.length ? names.join(', ') : 'no extra indexes'}`);
  }

  await mongoose.disconnect();
  console.log('Done.');
  process.exit(0);
}

void createIndexes();
