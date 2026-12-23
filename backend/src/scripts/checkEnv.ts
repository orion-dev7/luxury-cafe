/**
 * Environment readiness check — prints which integrations are configured
 * without revealing any secret values.
 *
 * Usage (from backend/):
 *   npm run env:check
 */
import { env } from '../config/env';

type Check = { name: string; ready: boolean; detail: string };

const isPlaceholder = (value: string) => {
  const normalized = value.trim().toLowerCase();
  return (
    !normalized ||
    normalized.length < 32 ||
    normalized.startsWith('change-me') ||
    normalized === 'dev-secret-do-not-use-in-prod' ||
    normalized === 'secret' ||
    normalized === 'jwt-secret' ||
    normalized === 'changeme' ||
    /change-me|dev-secret|do-not-use/.test(normalized)
  );
};

const checks: Check[] = [
  {
    name: 'MongoDB',
    ready: Boolean(env.MONGODB_URI),
    detail: env.MONGODB_URI ? 'URI set' : 'set MONGODB_URI',
  },
  {
    name: 'JWT secret',
    ready: !isPlaceholder(env.JWT_SECRET),
    detail: isPlaceholder(env.JWT_SECRET)
      ? 'set a random 32+ character secret'
      : 'strong custom secret set',
  },
  {
    name: 'Cloudinary',
    ready: Boolean(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET),
    detail: 'menu item images',
  },
  {
    name: 'Verify.ET API key',
    ready: Boolean(env.VERIFY_ET_API_KEY),
    detail: `${env.VERIFY_ET_BASE_URL} — free Starter plan`,
  },
  {
    name: 'Verify.ET webhook secret',
    ready: Boolean(env.VERIFY_ET_WEBHOOK_SECRET),
    detail: 'whsec_... from the Verify.ET dashboard',
  },
  {
    name: 'Verify.ET image processing',
    ready: env.VERIFY_ET_IMAGE_PROCESSING,
    detail: env.VERIFY_ET_IMAGE_PROCESSING ? 'enabled (uses image credits)' : 'off — reference entry only',
  },
  {
    name: 'API callback base',
    ready: Boolean(env.API_BASE_URL),
    detail: env.API_BASE_URL
      ? `${env.API_BASE_URL} — SMS DLR callback`
      : 'set API_BASE_URL for SMS delivery reports',
  },
  {
    name: 'Telegram bot',
    ready: Boolean(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_WEBHOOK_SECRET),
    detail: 'token + webhook secret; pair owner/branches in Settings',
  },
  {
    name: 'SMS (AfroMessage)',
    ready: Boolean(env.AFROMESSAGE_API_KEY && env.AFROMESSAGE_SENDER_ID),
    detail: `provider=${env.SMS_PROVIDER} — key + sender ID`,
  },
  {
    name: 'SMS DLR secret',
    ready: Boolean(env.AFROMESSAGE_DLR_SECRET),
    detail: env.AFROMESSAGE_DLR_SECRET
      ? 'callback URL signed with shared secret'
      : 'optional — DLR callback accepts unauthenticated posts',
  },
  {
    name: 'Web Push (VAPID)',
    ready: Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY),
    detail: 'public + private key',
  },
];

const green = (s: string) => `\x1b[32m${s}\x1b[0m`;
const dim = (s: string) => `\x1b[2m${s}\x1b[0m`;

console.log(`\nLuxury Café — environment check (${env.NODE_ENV})\n`);
for (const check of checks) {
  const mark = check.ready ? green('ready  ') : dim('pending');
  console.log(`  ${mark}  ${check.name.padEnd(28)} ${dim(check.detail)}`);
}
const readyCount = checks.filter((c) => c.ready).length;
console.log(`\n  ${readyCount}/${checks.length} integrations ready.`);
console.log(dim('  Pending items are expected until the matching phase; see docs/rebuild/phase-0.md.\n'));

if (env.NODE_ENV === 'production' && isPlaceholder(env.JWT_SECRET)) {
  console.error(
    'ERROR: JWT_SECRET must be at least 32 characters and not a development placeholder.'
  );
  process.exit(1);
}
