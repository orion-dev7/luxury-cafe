/**
 * Migration: unify the data model — copies the legacy singleton `Restaurant`
 * document onto `Branch` documents so branding/settings live on Branch.
 *
 * Phase 1 of the 20-phase plan: eliminate the Restaurant vs Organization/Branch
 * dual-source-of-truth that breaks multi-branch.
 *
 * This script is idempotent — safe to re-run. It only fills in Branch fields
 * that are missing/default so it never overwrites data already on a Branch.
 *
 * Run: npx ts-node scripts/migrateRestaurantToBranch.ts
 */
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Restaurant from '../src/models/Restaurant';
import Branch from '../src/models/Branch';

dotenv.config();

const copyIfMissing = <T>(target: any, key: string, source: T, sourceKey?: string) => {
  const src = sourceKey ? (source as any)?.[sourceKey] : source;
  const dest = target.get?.(key) ?? target[key];
  const isMissing = dest === undefined || dest === null || dest === '';

  if (isMissing && src !== undefined && src !== null && src !== '') {
    target[key] = src;
    return true;
  }
  return false;
};

const migrate = async () => {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('MONGODB_URI not set in backend/.env');
    process.exit(1);
  }

  await mongoose.connect(uri);
  console.log(`Connected: ${mongoose.connection.host}`);

  const restaurant = await Restaurant.findOne().lean();
  if (!restaurant) {
    console.log('No legacy Restaurant document found — nothing to migrate.');
    await mongoose.disconnect();
    return;
  }

  console.log(`Found legacy Restaurant: "${restaurant.name}"`);

  // Merge into all active branches (and a fallback: all branches).
  const branches = await Branch.find({});
  if (branches.length === 0) {
    console.log('No Branches found — create a branch first, then re-run this migration.');
    await mongoose.disconnect();
    return;
  }

  let updatedCount = 0;
  for (const branch of branches) {
    let changed = false;

    // Copy descriptive fields only if missing on the branch
    changed = copyIfMissing(branch, 'nameAm', restaurant.nameAm) || changed;
    changed = copyIfMissing(branch, 'description', restaurant.description) || changed;
    changed = copyIfMissing(branch, 'phone', restaurant.phone) || changed;
    changed = copyIfMissing(branch, 'email', restaurant.email) || changed;
    changed = copyIfMissing(branch, 'address', restaurant.address) || changed;

    // settings (colors / logo)
    changed = copyIfMissing(branch.settings, 'logoUrl', restaurant.settings?.logoUrl) || changed;
    changed = copyIfMissing(branch.settings, 'primaryColor', restaurant.settings?.primaryColor) || changed;
    changed = copyIfMissing(branch.settings, 'secondaryColor', restaurant.settings?.secondaryColor) || changed;

    // openingHours array only if branch has none
    if (!branch.openingHours || branch.openingHours.length === 0) {
      if (restaurant.openingHours && restaurant.openingHours.length > 0) {
        branch.openingHours = restaurant.openingHours;
        changed = true;
      }
    }

    // socialLinks — merge any restaurant platform URLs missing on the branch
    if (restaurant.socialLinks && restaurant.socialLinks.length > 0) {
      for (const link of restaurant.socialLinks) {
        if (!link || !link.platform) continue;
        const exists = (branch.socialLinks || []).some((l: any) => l.platform === link.platform);
        if (!exists) {
          branch.socialLinks = [...(branch.socialLinks || []), link];
          changed = true;
        }
      }
    }

    if (changed) {
      await branch.save();
      updatedCount++;
      console.log(`Updated Branch: ${branch.name} (${branch._id})`);
    }
  }

  console.log(`\nMigration complete. ${updatedCount}/${branches.length} branches updated.`);
  console.log('The legacy Restaurant model is now unused. Keep the file or archive it.');

  await mongoose.disconnect();
};

migrate().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});