/**
 * Read-only launch smoke checks against a running API + web deployment.
 * Used by `npm run smoke:launch` and unit-tested with a fake fetch.
 */
export interface HttpResponseLike {
  status: number;
  headers: { get(name: string): string | null };
  json(): Promise<unknown>;
  text(): Promise<string>;
}

export interface SmokeFetchInit {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  signal?: AbortSignal;
}

export type SmokeFetch = (
  url: string,
  init?: SmokeFetchInit
) => Promise<HttpResponseLike>;

export interface SmokeOptions {
  apiUrl: string;
  webUrl?: string;
  branchSlug?: string;
  fetchImpl?: SmokeFetch;
  timeoutMs?: number;
}

export interface SmokeStep {
  name: string;
  ok: boolean;
  detail: string;
  status?: number;
}

export interface SmokeResult {
  ok: boolean;
  steps: SmokeStep[];
  branchSlug?: string;
}

type JsonObject = Record<string, unknown>;

const asObject = (value: unknown): JsonObject =>
  value && typeof value === 'object' ? (value as JsonObject) : {};

const readJson = async (response: HttpResponseLike): Promise<JsonObject> => {
  try {
    return asObject(await response.json());
  } catch {
    return {};
  }
};

const request = async (
  fetchImpl: SmokeFetch,
  url: string,
  options: { headers?: Record<string, string>; timeoutMs: number }
): Promise<HttpResponseLike> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs);
  try {
    return await fetchImpl(url, {
      headers: options.headers,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
};

const trimUrl = (value: string): string => value.replace(/\/+$/, '');

export const runLaunchSmoke = async (
  options: SmokeOptions
): Promise<SmokeResult> => {
  const apiUrl = trimUrl(options.apiUrl);
  const webUrl = options.webUrl ? trimUrl(options.webUrl) : undefined;
  const fetchImpl: SmokeFetch = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 10_000;
  const steps: SmokeStep[] = [];
  let branchSlug = options.branchSlug?.trim() || undefined;

  const add = (step: SmokeStep) => {
    steps.push(step);
  };

  // 1 — API health + database connection
  try {
    const response = await request(fetchImpl, `${apiUrl}/api/health`, {
      timeoutMs,
    });
    const body = await readJson(response);
    const db = typeof body.db === 'string' ? body.db : 'unknown';
    const ok = response.status === 200 && body.success === true && db === 'connected';
    add({
      name: 'API health',
      ok,
      status: response.status,
      detail: ok
        ? `api up, db=${db}`
        : `expected HTTP 200 with db=connected, got HTTP ${response.status}, db=${db}`,
    });
  } catch (error) {
    add({
      name: 'API health',
      ok: false,
      detail: `request failed: ${(error as Error).message}`,
    });
  }

  // 2 — public branches list (also picks the branch for the rest of the run)
  try {
    const response = await request(fetchImpl, `${apiUrl}/api/menu/branches`, {
      timeoutMs,
    });
    const body = await readJson(response);
    const data = Array.isArray(body.data) ? body.data : [];
    const slugs = data
      .map((branch) => asObject(branch).slug)
      .filter((slug): slug is string => typeof slug === 'string' && slug.length > 0);
    if (!branchSlug && slugs.length > 0) branchSlug = slugs[0];
    const ok =
      response.status === 200 &&
      body.success === true &&
      slugs.length > 0 &&
      Boolean(branchSlug) &&
      slugs.includes(branchSlug as string);
    add({
      name: 'Public branches',
      ok,
      status: response.status,
      detail: ok
        ? `${slugs.length} active branch(es), using "${branchSlug}"`
        : branchSlug && !slugs.includes(branchSlug)
          ? `branch slug "${branchSlug}" is not active/public`
          : `expected HTTP 200 with at least one public branch (got ${response.status})`,
    });
  } catch (error) {
    add({
      name: 'Public branches',
      ok: false,
      detail: `request failed: ${(error as Error).message}`,
    });
  }

  // 3 — complete menu + ETag revalidation
  if (!branchSlug) {
    add({
      name: 'Public menu',
      ok: false,
      detail: 'skipped — no public branch slug available',
    });
  } else {
    const menuUrl = `${apiUrl}/api/menu?slug=${encodeURIComponent(branchSlug)}`;
    try {
      const response = await request(fetchImpl, menuUrl, { timeoutMs });
      const body = await readJson(response);
      const data = asObject(body.data);
      const foods = Array.isArray(data.foods) ? data.foods : [];
      const etag = response.headers.get('etag');
      const ok =
        response.status === 200 &&
        body.success === true &&
        foods.length > 0 &&
        Boolean(etag);
      add({
        name: 'Public menu',
        ok,
        status: response.status,
        detail: ok
          ? `${foods.length} food item(s), ETag present`
          : `expected HTTP 200 menu with foods and ETag (got ${response.status})`,
      });

      if (ok && etag) {
        const revalidate = await request(fetchImpl, menuUrl, {
          headers: { 'If-None-Match': etag },
          timeoutMs,
        });
        const cacheOk = revalidate.status === 304;
        add({
          name: 'Menu ETag cache',
          ok: cacheOk,
          status: revalidate.status,
          detail: cacheOk
            ? 'conditional request returned 304'
            : `expected HTTP 304 for If-None-Match, got ${revalidate.status}`,
        });
      }
    } catch (error) {
      add({
        name: 'Public menu',
        ok: false,
        detail: `request failed: ${(error as Error).message}`,
      });
    }
  }

  // 4 — deployed frontend surfaces
  if (webUrl && branchSlug) {
    const webChecks: Array<{ name: string; path: string }> = [
      { name: 'Branch page', path: `/b/${encodeURIComponent(branchSlug)}` },
      { name: 'Admin login page', path: '/admin/login' },
    ];
    for (const check of webChecks) {
      try {
        const response = await request(fetchImpl, `${webUrl}${check.path}`, {
          timeoutMs,
        });
        const html = await response.text();
        const ok =
          response.status === 200 &&
          html.toLowerCase().includes('<!doctype html');
        add({
          name: check.name,
          ok,
          status: response.status,
          detail: ok
            ? `${webUrl}${check.path} served HTML`
            : `expected HTTP 200 HTML at ${webUrl}${check.path} (got ${response.status})`,
        });
      } catch (error) {
        add({
          name: check.name,
          ok: false,
          detail: `request failed: ${(error as Error).message}`,
        });
      }
    }
  }

  return {
    ok: steps.length > 0 && steps.every((step) => step.ok),
    steps,
    branchSlug,
  };
};
