import {
  evaluateLaunchReadiness,
  isValidTimeZone,
  isSecurePublicUrl,
  type LaunchConfig,
} from '../config/launchReadiness';
import {
  runLaunchSmoke,
  type HttpResponseLike,
  type SmokeFetch,
} from '../services/launchSmoke';
import { summarizeLoad } from '../services/loadSmoke';

const baseConfig = (overrides: Partial<LaunchConfig> = {}): LaunchConfig => ({
  NODE_ENV: 'production',
  MONGODB_URI: 'mongodb+srv://user:pass@cluster.example.net/luxury_cafe',
  JWT_SECRET: 'a'.repeat(48),
  CORS_ORIGINS: 'https://menu.luxurycafe.et,https://admin.luxurycafe.et',
  PUBLIC_BASE_URL: 'https://menu.luxurycafe.et',
  ADMIN_BASE_URL: 'https://admin.luxurycafe.et',
  API_BASE_URL: 'https://api.luxurycafe.et',
  ORDER_TIMEZONE: 'Africa/Addis_Ababa',
  CLOUDINARY_CLOUD_NAME: 'demo',
  CLOUDINARY_API_KEY: 'key',
  CLOUDINARY_API_SECRET: 'secret',
  VERIFY_ET_BASE_URL: 'https://verify.et',
  VERIFY_ET_API_KEY: 'verify-key',
  VERIFY_ET_WEBHOOK_SECRET: 'whsec_demo',
  VERIFY_ET_IMAGE_PROCESSING: true,
  TELEGRAM_BOT_TOKEN: 'bot-token',
  TELEGRAM_WEBHOOK_SECRET: 'telegram-secret',
  SMS_PROVIDER: 'afromessage',
  AFROMESSAGE_API_KEY: 'sms-key',
  AFROMESSAGE_SENDER_ID: 'LUXCAFE',
  AFROMESSAGE_DLR_SECRET: 'dlr-secret',
  VAPID_PUBLIC_KEY: 'public-key',
  VAPID_PRIVATE_KEY: 'private-key',
  ...overrides,
});

const checkOf = (config: LaunchConfig, name: string) =>
  evaluateLaunchReadiness(config).checks.find((check) => check.name === name)!;

describe('launch readiness evaluation', () => {
  it('marks a complete production configuration ready with no blocking errors', () => {
    const readiness = evaluateLaunchReadiness(baseConfig());
    expect(readiness.blockingErrors).toEqual([]);
    expect(readiness.checks.every((check) => check.ready)).toBe(true);
    expect(readiness.checks).toHaveLength(14);
  });

  it('flags localhost URLs and local MongoDB in production but not development', () => {
    const prod = baseConfig({
      MONGODB_URI: 'mongodb://127.0.0.1:27017/luxury_cafe',
      PUBLIC_BASE_URL: 'http://localhost:4000',
      ADMIN_BASE_URL: 'http://localhost:4000',
      API_BASE_URL: 'http://localhost:5001',
    });
    expect(checkOf(prod, 'MongoDB').ready).toBe(false);
    expect(checkOf(prod, 'Public/Admin URLs').ready).toBe(false);
    expect(checkOf(prod, 'API callback base').ready).toBe(false);

    const dev = baseConfig({
      NODE_ENV: 'development',
      MONGODB_URI: 'mongodb://127.0.0.1:27017/luxury_cafe',
      PUBLIC_BASE_URL: 'http://localhost:4000',
      ADMIN_BASE_URL: 'http://localhost:4000',
      API_BASE_URL: 'http://localhost:5001',
      CORS_ORIGINS: '',
    });
    const readiness = evaluateLaunchReadiness(dev);
    expect(checkOf(dev, 'MongoDB').ready).toBe(true);
    expect(checkOf(dev, 'Public/Admin URLs').ready).toBe(true);
    expect(checkOf(dev, 'CORS allowlist').ready).toBe(false);
    expect(readiness.blockingErrors).toEqual([]);
  });

  it('reports blocking production errors for weak secrets and CORS', () => {
    const readiness = evaluateLaunchReadiness(
      baseConfig({ JWT_SECRET: 'dev-secret-do-not-use-in-prod', CORS_ORIGINS: '' })
    );
    expect(readiness.blockingErrors.length).toBeGreaterThanOrEqual(2);
    expect(checkOf(baseConfig({ CORS_ORIGINS: '' }), 'CORS allowlist').ready).toBe(false);
    expect(
      checkOf(baseConfig({ CORS_ORIGINS: 'https://menu.example.com/path' }), 'CORS allowlist')
        .ready
    ).toBe(false);
  });

  it('validates URLs and time zones', () => {
    expect(isSecurePublicUrl('https://menu.example.com', true)).toBe(true);
    expect(isSecurePublicUrl('http://menu.example.com', true)).toBe(false);
    expect(isSecurePublicUrl('https://localhost:4000', true)).toBe(false);
    expect(isSecurePublicUrl('http://localhost:4000', false)).toBe(true);
    expect(isSecurePublicUrl('not a url', false)).toBe(false);

    expect(isValidTimeZone('Africa/Addis_Ababa')).toBe(true);
    expect(isValidTimeZone('Not/AZone')).toBe(false);
    expect(checkOf(baseConfig({ ORDER_TIMEZONE: 'Not/AZone' }), 'Order timezone').ready).toBe(
      false
    );
  });
});

const fakeResponse = (
  status: number,
  body: unknown,
  headers: Record<string, string> = {}
): HttpResponseLike => ({
  status,
  headers: { get: (name) => headers[name.toLowerCase()] ?? headers[name] ?? null },
  json: async () => body,
  text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
});

describe('launch smoke runner', () => {
  const happyFetch = (): SmokeFetch => async (url, init) => {
    if (url.endsWith('/api/health')) {
      return fakeResponse(200, { success: true, db: 'connected' });
    }
    if (url.endsWith('/api/menu/branches')) {
      return fakeResponse(200, { success: true, data: [{ id: 'b1', slug: 'bole' }] });
    }
    if (url.includes('/api/menu?slug=bole')) {
      if (init?.headers?.['If-None-Match'] === 'W/"etag-1"') {
        return fakeResponse(304, null, { etag: 'W/"etag-1"' });
      }
      return fakeResponse(
        200,
        { success: true, data: { foods: [{ id: 'f1' }] } },
        { etag: 'W/"etag-1"' }
      );
    }
    if (url.endsWith('/b/bole') || url.endsWith('/admin/login')) {
      return fakeResponse(200, '<!doctype html><html></html>');
    }
    return fakeResponse(404, {});
  };

  it('passes all read-only checks on a healthy stack', async () => {
    const result = await runLaunchSmoke({
      apiUrl: 'http://api.test/',
      webUrl: 'http://web.test/',
      fetchImpl: happyFetch(),
    });
    expect(result.ok).toBe(true);
    expect(result.branchSlug).toBe('bole');
    expect(result.steps.map((step) => step.name)).toEqual([
      'API health',
      'Public branches',
      'Public menu',
      'Menu ETag cache',
      'Branch page',
      'Admin login page',
    ]);
  });

  it('fails when the database is disconnected and when a branch slug is inactive', async () => {
    const fetchImpl: SmokeFetch = async (url, init) => {
      if (url.endsWith('/api/health')) {
        return fakeResponse(200, { success: true, db: 'disconnected' });
      }
      if (url.endsWith('/api/menu/branches')) {
        return fakeResponse(200, { success: true, data: [{ slug: 'bole' }] });
      }
      return happyFetch()(url, init);
    };
    const result = await runLaunchSmoke({
      apiUrl: 'http://api.test',
      branchSlug: 'missing',
      fetchImpl,
    });
    expect(result.ok).toBe(false);
    expect(result.steps.find((step) => step.name === 'API health')?.ok).toBe(false);
    expect(result.steps.find((step) => step.name === 'Public branches')?.ok).toBe(false);
    expect(result.steps.find((step) => step.name === 'Public menu')?.ok).toBe(false);
  });

  it('fails when menu ETag revalidation does not return 304', async () => {
    const fetchImpl: SmokeFetch = async (url, init) => {
      if (url.includes('/api/menu?slug=bole') && init?.headers?.['If-None-Match']) {
        return fakeResponse(200, { success: true, data: { foods: [{ id: 'f1' }] } });
      }
      return happyFetch()(url, init);
    };
    const result = await runLaunchSmoke({
      apiUrl: 'http://api.test',
      fetchImpl,
    });
    expect(result.ok).toBe(false);
    expect(result.steps.find((step) => step.name === 'Menu ETag cache')?.ok).toBe(false);
  });
});

describe('load smoke summary', () => {
  it('counts status classes and computes p50/p95/max latency', () => {
    const summary = summarizeLoad([
      { status: 200, ms: 10 },
      { status: 200, ms: 20 },
      { status: 200, ms: 30 },
      { status: 429, ms: 40 },
      { status: 500, ms: 50 },
      { status: 400, ms: 100 },
    ]);
    expect(summary.total).toBe(6);
    expect(summary.ok2xx).toBe(3);
    expect(summary.rateLimited).toBe(1);
    expect(summary.clientErrors).toBe(1);
    expect(summary.serverErrors).toBe(1);
    expect(summary.statusCounts).toEqual({ '200': 3, '400': 1, '429': 1, '500': 1 });
    expect(summary.p50Ms).toBe(30);
    expect(summary.p95Ms).toBe(100);
    expect(summary.maxMs).toBe(100);
    expect(summarizeLoad([]).p95Ms).toBe(0);
  });
});
