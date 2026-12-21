/**
 * Phase 20 — Create MongoDB compound indexes for hot query paths.
 *
 * Indexes are declared in models (Order, Food, InventoryItem). Mongoose does
 * NOT auto-create them when `autoIndex: false` (production), so run this once:
 *
 *   npm run db:indexes
 *
 * It creates the declared indexes idempotently (safe to run repeatedly).
 */
import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

import '../models/Order';
import '../models/Food';
import '../models/InventoryItem';
import '../models/ActivityLog';
import '../models/Notification';
import '../models/AnalyticsEvent';

async function createIndexes(): Promise<void> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('MONGODB_URI is not set. Aborting.');
    process.exit(1);
  }

  await mongoose.connect(uri, { autoIndex: false });
  console.log('Connected. Syncing indexes…');

  const modelNames = ['Order', 'Food', 'InventoryItem', 'ActivityLog', 'Notification', 'AnalyticsEvent'];
  for (const name of modelNames) {
    const model = mongoose.models[name];
    if (!model) {
      console.warn(`  ! model "${name}" not registered — skipping`);
      continue;
    }
    await model.createIndexes();
    // createIndexes() resolves to void/empty in the installed mongoose —
    // read the *actual* indexes back so the run self-confirms (read-only,
    // additive, never drops; safe to re-run).
    const actual = await model.collection.getIndexes();
    const paths = (spec: unknown): string => {
      if (Array.isArray(spec)) {
        // driver returns [name, [[field, dir], …] | [field, dir] | field]
        return spec
          .map((tuple) => String(Array.isArray(tuple) ? `${tuple[0]}:${tuple[1]}` : tuple))
          .join(', ');
      }
      if (spec && typeof spec === 'object') {
        return Object.entries(spec as Record<string, unknown>)
          .map(([field, dir]) => `${field}:${dir}`)
          .join(', ');
      }
      return String(spec);
    };
    const names = Object.entries(actual)
      .filter(([name]) => name !== '_id_')
      .map(([name, spec]) => `${name}(${paths(spec)})`);
    console.log(`  ${model.collection.name}: ${names.length ? names.join(', ') : 'NO COMPOUND INDEXES PRESENT'}`);
  }

  await mongoose.disconnect();
  console.log('Done.');
  process.exit(0);
}

void createIndexes();
