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

  // The duplicate-receipt index changed from per-branch to global across all
  // branches/days/banks. Refuse to continue if legacy data already contains
  // cross-branch duplicates — those need manual reconciliation first.
  const paymentAttemptModel = mongoose.models.PaymentAttempt;
  if (paymentAttemptModel) {
    const duplicates = await paymentAttemptModel.collection
      .aggregate([
        { $match: { reference: { $type: 'string' } } },
        {
          $group: {
            _id: '$reference',
            count: { $sum: 1 },
            branches: { $addToSet: '$branchId' },
            orderIds: { $push: '$orderId' },
          },
        },
        { $match: { count: { $gt: 1 } } },
        { $limit: 20 },
      ])
      .toArray();
    if (duplicates.length > 0) {
      console.error(
        `  ! PaymentAttempt has ${duplicates.length} duplicate transaction reference(s) across branches/banks:`
      );
      for (const dup of duplicates) {
        console.error(
          `    - ${dup._id}: ${dup.count} attempts (orders: ${dup.orderIds
            .map(String)
            .join(', ')})`
        );
      }
      console.error(
        '  Reconcile these attempts manually before creating the global unique reference index.'
      );
      await mongoose.disconnect();
      process.exit(1);
    }
  }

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

  // Remove the superseded branch-scoped receipt index after the new global
  // reference index exists, so uniqueness is never absent (even briefly).
  if (paymentAttemptModel) {
    const actual = await paymentAttemptModel.collection.indexes();
    for (const index of actual) {
      const keys = index.key || {};
      const isLegacyBranchScopedReceiptIndex =
        Object.keys(keys).length === 3 &&
        keys.branchId === 1 &&
        keys.bank === 1 &&
        keys.reference === 1;
      if (isLegacyBranchScopedReceiptIndex && index.name) {
        await paymentAttemptModel.collection.dropIndex(index.name);
        console.log(
          `  dropped obsolete index ${paymentAttemptModel.collection.name}.${index.name}`
        );
      }
    }
  }

  await mongoose.disconnect();
  console.log('Done.');
  process.exit(0);
}

void createIndexes();
