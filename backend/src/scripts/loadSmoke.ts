/**
 * Launch load smoke — 50 concurrent requests by default.
 *
 * Modes:
 *   read    (default) concurrent GET /api/menu?slug=... — safe for any env.
 *   orders  concurrent POST /api/public/orders — writes real AWAITING_PAYMENT
 *           orders (they expire after ORDER_EXPIRY_MINUTES). Requires
 *           LOAD_SMOKE_ALLOW_WRITES=1 and should only target a staging/test
 *           database, never production.
 *
 * Usage (from backend/):
 *   npm run load:smoke
 *   LOAD_SMOKE_API_URL=https://api.example.com LOAD_SMOKE_CONCURRENCY=50 \
 *     LOAD_SMOKE_BRANCH_SLUG=bole npm run load:smoke
 *   LOAD_SMOKE_MODE=orders LOAD_SMOKE_ALLOW_WRITES=1 npm run load:smoke
 */
import { summarizeLoad, type LoadSample } from '../services/loadSmoke';

const green = (s: string) => `\x1b[32m${s}\x1b[0m`;
const red = (s: string) => `\x1b[31m${s}\x1b[0m`;
const dim = (s: string) => `\x1b[2m${s}\x1b[0m`;

const apiUrl = (process.env.LOAD_SMOKE_API_URL || 'http://localhost:5001').replace(
  /\/+$/,
  ''
);
const concurrency = Math.max(
  1,
  Math.min(500, Number(process.env.LOAD_SMOKE_CONCURRENCY || '50') || 50)
);
const mode = (process.env.LOAD_SMOKE_MODE || 'read').trim().toLowerCase();
const requestedSlug = process.env.LOAD_SMOKE_BRANCH_SLUG?.trim();

const asObject = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' ? (value as Record<string, unknown>) : {};

const getJson = async (path: string) => {
  const response = await fetch(`${apiUrl}${path}`, {
    headers: { Accept: 'application/json' },
  });
  const body = asObject(await response.json().catch(() => ({})));
  return { response, body };
};

const timed = async <T>(fn: () => Promise<T>): Promise<{ value: T; ms: number }> => {
  const started = Date.now();
  const value = await fn();
  return { value, ms: Date.now() - started };
};

const resolveBranchSlug = async (): Promise<string> => {
  if (requestedSlug) return requestedSlug;
  const { response, body } = await getJson('/api/menu/branches');
  if (!response.ok) {
    throw new Error(`GET /api/menu/branches returned HTTP ${response.status}`);
  }
  const branches = Array.isArray(body.data) ? body.data : [];
  const first = branches
    .map((branch) => asObject(branch).slug)
    .find((slug): slug is string => typeof slug === 'string' && slug.length > 0);
  if (!first) throw new Error('No public branch found — set LOAD_SMOKE_BRANCH_SLUG');
  return first;
};

const resolveFoodId = async (slug: string): Promise<string> => {
  const { response, body } = await getJson(`/api/menu?slug=${encodeURIComponent(slug)}`);
  if (!response.ok) {
    throw new Error(`GET /api/menu returned HTTP ${response.status}`);
  }
  const foods = Array.isArray(asObject(body.data).foods)
    ? (asObject(body.data).foods as unknown[])
    : [];
  for (const item of foods) {
    const food = asObject(item);
    const id = food.id ?? food._id;
    if (typeof id === 'string' && id.length > 0) return id;
  }
  throw new Error('No food item found in branch menu');
};

const runReadLoad = async (slug: string): Promise<{ samples: LoadSample[]; ok: boolean }> => {
  const url = `${apiUrl}/api/menu?slug=${encodeURIComponent(slug)}`;
  const samples = await Promise.all(
    Array.from({ length: concurrency }, async () => {
      const { value, ms } = await timed(async () => {
        const response = await fetch(url, { headers: { Accept: 'application/json' } });
        await response.arrayBuffer().catch(() => undefined);
        return response.status;
      });
      return { status: value, ms };
    })
  );
  const summary = summarizeLoad(samples);
  const ok =
    summary.total === concurrency &&
    summary.ok2xx > 0 &&
    summary.serverErrors === 0 &&
    summary.rateLimited === 0 &&
    summary.clientErrors === 0;
  return { samples, ok };
};

const runOrderLoad = async (
  slug: string
): Promise<{ samples: LoadSample[]; ok: boolean }> => {
  if (process.env.LOAD_SMOKE_ALLOW_WRITES !== '1') {
    throw new Error(
      'Order load writes real orders. Set LOAD_SMOKE_ALLOW_WRITES=1 and target a staging/test database.'
    );
  }
  const foodId = await resolveFoodId(slug);
  const runId = `load-${Date.now().toString(36)}`;
  const samples = await Promise.all(
    Array.from({ length: concurrency }, async (_, index) => {
      const payload = {
        branchSlug: slug,
        orderType: 'PICKUP',
        customerName: `Load Smoke ${index + 1}`,
        customerPhone: `+251911${String(100000 + index).slice(-6).padStart(6, '0')}`,
        items: [{ foodId, quantity: 1 }],
        clientRequestId: `${runId}-${index}`,
      };
      const { value, ms } = await timed(async () => {
        const response = await fetch(`${apiUrl}/api/public/orders`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(payload),
        });
        await response.arrayBuffer().catch(() => undefined);
        return response.status;
      });
      return { status: value, ms };
    })
  );
  const summary = summarizeLoad(samples);
  const unexpected =
    summary.serverErrors > 0 ||
    summary.clientErrors > 0 ||
    summary.rateLimited > concurrency ||
    summary.ok2xx === 0 ||
    summary.ok2xx + summary.rateLimited !== concurrency;
  return { samples, ok: !unexpected };
};

const main = async () => {
  if (mode !== 'read' && mode !== 'orders') {
    console.error(`Unknown LOAD_SMOKE_MODE="${mode}" (use read or orders)`);
    process.exit(1);
  }

  console.log(
    `\nLuxury Café — load smoke (${mode}, concurrency ${concurrency}, API ${apiUrl})\n`
  );

  let slug = '';
  try {
    slug = await resolveBranchSlug();
    console.log(`  branch: ${slug}`);
    if (mode === 'orders') {
      console.log(
        dim(
          '  Note: writes real AWAITING_PAYMENT orders to the target database; use staging/test only.\n'
        )
      );
    }
  } catch (error) {
    console.error(`${red('Setup failed:')} ${(error as Error).message}`);
    process.exit(1);
  }

  let result: { samples: LoadSample[]; ok: boolean };
  try {
    result = mode === 'orders' ? await runOrderLoad(slug) : await runReadLoad(slug);
  } catch (error) {
    console.error(`${red('Load smoke failed:')} ${(error as Error).message}`);
    process.exit(1);
  }

  const summary = summarizeLoad(result.samples);
  console.log(`  results: ${summary.total} requests`);
  console.log(`  statuses: ${JSON.stringify(summary.statusCounts)}`);
  console.log(
    `  2xx=${summary.ok2xx}  429=${summary.rateLimited}  4xx=${summary.clientErrors}  5xx=${summary.serverErrors}`
  );
  console.log(
    `  latency: p50=${summary.p50Ms}ms  p95=${summary.p95Ms}ms  max=${summary.maxMs}ms`
  );

  if (mode === 'orders') {
    console.log(
      dim('  429 responses are expected above the 30/min order-create limit per IP.')
    );
  }

  console.log(
    result.ok
      ? `\n${green('Load smoke passed.')}\n`
      : `\n${red('Load smoke failed.')}\n`
  );
  process.exit(result.ok ? 0 : 1);
};

void main();
