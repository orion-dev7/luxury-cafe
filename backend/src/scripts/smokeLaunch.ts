/**
 * Read-only launch smoke against a running API and frontend.
 *
 * Usage (from backend/):
 *   npm run smoke:launch
 *   SMOKE_API_URL=https://api.example.com SMOKE_WEB_URL=https://menu.example.com \
 *     SMOKE_BRANCH_SLUG=bole npm run smoke:launch
 *
 * Environment:
 *   SMOKE_API_URL      default http://localhost:5001
 *   SMOKE_WEB_URL      default http://localhost:4000
 *   SMOKE_SKIP_WEB=1   skip frontend checks
 *   SMOKE_BRANCH_SLUG  optional branch slug (defaults to first public branch)
 */
import { runLaunchSmoke } from '../services/launchSmoke';

const green = (s: string) => `\x1b[32m${s}\x1b[0m`;
const red = (s: string) => `\x1b[31m${s}\x1b[0m`;
const dim = (s: string) => `\x1b[2m${s}\x1b[0m`;

const main = async () => {
  const apiUrl = process.env.SMOKE_API_URL || 'http://localhost:5001';
  const skipWeb = process.env.SMOKE_SKIP_WEB === '1';
  const webUrl = skipWeb
    ? undefined
    : process.env.SMOKE_WEB_URL || 'http://localhost:4000';

  console.log(`\nLuxury Café — launch smoke\n  API: ${apiUrl}`);
  if (webUrl) console.log(`  Web: ${webUrl}`);
  console.log('');

  const result = await runLaunchSmoke({
    apiUrl,
    webUrl,
    branchSlug: process.env.SMOKE_BRANCH_SLUG,
  });

  for (const step of result.steps) {
    const mark = step.ok ? green('PASS') : red('FAIL');
    console.log(
      `  ${mark}  ${step.name.padEnd(20)} ${dim(step.detail)}`
    );
  }

  console.log(
    result.ok
      ? `\n${green('All smoke checks passed.')}\n`
      : `\n${red('Smoke checks failed.')}\n`
  );
  process.exit(result.ok ? 0 : 1);
};

void main();
