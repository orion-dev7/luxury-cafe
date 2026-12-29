/**
 * Environment readiness check — prints which integrations are configured
 * without revealing any secret values.
 *
 * Usage (from backend/):
 *   npm run env:check
 */
import { env } from '../config/env';
import { evaluateLaunchReadiness } from '../config/launchReadiness';

const { checks, blockingErrors } = evaluateLaunchReadiness(env);

const green = (s: string) => `\x1b[32m${s}\x1b[0m`;
const dim = (s: string) => `\x1b[2m${s}\x1b[0m`;
const red = (s: string) => `\x1b[31m${s}\x1b[0m`;

console.log(`\nLuxury Café — launch readiness check (${env.NODE_ENV})\n`);
for (const check of checks) {
  const mark = check.ready ? green('ready  ') : dim('pending');
  console.log(`  ${mark}  ${check.name.padEnd(28)} ${dim(check.detail)}`);
}
const readyCount = checks.filter((c) => c.ready).length;
console.log(`\n  ${readyCount}/${checks.length} integrations/launch checks ready.`);
console.log(dim('  Pending items are expected until the matching account/config is provided; see docs/runbook.md.\n'));

if (blockingErrors.length > 0) {
  for (const message of blockingErrors) {
    console.error(red(`ERROR: ${message}`));
  }
  process.exit(1);
}
