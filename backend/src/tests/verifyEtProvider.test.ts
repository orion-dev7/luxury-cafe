import { env } from '../config/env';
import { verifyEtProvider } from '../services/verify/verifyEt';

const originalFetch = global.fetch;
const originalKey = env.VERIFY_ET_API_KEY;
const originalBaseUrl = env.VERIFY_ET_BASE_URL;
const originalImageFlag = env.VERIFY_ET_IMAGE_PROCESSING;

const jsonResponse = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });

describe('Verify.ET provider adapter', () => {
  beforeEach(() => {
    (env as any).VERIFY_ET_API_KEY = 'VERIFY_BANK_ET_test';
    (env as any).VERIFY_ET_BASE_URL = 'https://verify.et';
    (env as any).VERIFY_ET_IMAGE_PROCESSING = false;
  });

  afterEach(() => {
    jest.restoreAllMocks();
    global.fetch = originalFetch;
  });

  afterAll(() => {
    (env as any).VERIFY_ET_API_KEY = originalKey;
    (env as any).VERIFY_ET_BASE_URL = originalBaseUrl;
    (env as any).VERIFY_ET_IMAGE_PROCESSING = originalImageFlag;
    global.fetch = originalFetch;
  });

  it('sends JSON reference + settlementAccount + Idempotency-Key and maps 200', async () => {
    const fetchMock = jest.fn().mockResolvedValue(
      jsonResponse(200, {
        success: true,
        data: [{ verified: true, status: 'success', amount: 500, currency: 'ETB' }],
      })
    );
    global.fetch = fetchMock as any;

    const outcome = await verifyEtProvider.submit(
      {
        bank: 'telebirr',
        reference: 'FT24ABC123',
        settlementAccount: '0911000101',
        phone: '+251911234567',
      },
      'order-1:attempt-1'
    );

    expect(outcome.kind).toBe('SYNC_RESULT');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://verify.et/api/verify');
    expect(init.headers['x-api-key']).toBe('VERIFY_BANK_ET_test');
    expect(init.headers['Idempotency-Key']).toBe('order-1:attempt-1');
    expect(init.headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(init.body)).toEqual({
      bank: 'telebirr',
      reference: 'FT24ABC123',
      settlementAccount: '0911000101',
      phone: '+251911234567',
    });
  });

  it('maps 202 to PENDING with the request id', async () => {
    global.fetch = jest.fn().mockResolvedValue(
      jsonResponse(202, { requestId: 'req_123', statusUrl: '/api/verify/req_123' })
    ) as any;

    const outcome = await verifyEtProvider.submit(
      { bank: 'cbe', reference: 'FT24ABC123' },
      'order-1:attempt-2'
    );

    expect(outcome).toEqual({
      kind: 'PENDING',
      requestId: 'req_123',
      statusUrl: '/api/verify/req_123',
      raw: { requestId: 'req_123', statusUrl: '/api/verify/req_123' },
    });
  });

  it.each([
    [402, {}, 'NO_CREDITS'],
    [422, {}, 'CONFLICT'],
    [503, {}, 'UNAVAILABLE'],
    [502, {}, 'UNAVAILABLE'],
    [500, {}, 'ERROR'],
  ] as const)('maps HTTP %i to %s', async (status, headers, code) => {
    global.fetch = jest.fn().mockResolvedValue(jsonResponse(status, { error: 'x' }, headers)) as any;

    const outcome = await verifyEtProvider.submit(
      { bank: 'telebirr', reference: 'FT24ABC123' },
      'idem'
    );

    expect(outcome.kind).toBe('PROVIDER_ERROR');
    if (outcome.kind === 'PROVIDER_ERROR') {
      expect(outcome.code).toBe(code);
      expect(outcome.httpStatus).toBe(status);
    }
  });

  it('maps 429 with Retry-After seconds', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(jsonResponse(429, { error: 'slow down' }, { 'Retry-After': '45' })) as any;

    const outcome = await verifyEtProvider.submit(
      { bank: 'cbe', reference: 'FT24ABC123' },
      'idem'
    );

    expect(outcome).toMatchObject({
      kind: 'PROVIDER_ERROR',
      code: 'RATE_LIMITED',
      httpStatus: 429,
      retryAfterSeconds: 45,
    });
  });

  it('maps network failures to UNAVAILABLE', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('ECONNREFUSED')) as any;

    const outcome = await verifyEtProvider.submit(
      { bank: 'cbe', reference: 'FT24ABC123' },
      'idem'
    );

    expect(outcome).toMatchObject({ kind: 'PROVIDER_ERROR', code: 'UNAVAILABLE' });
  });

  it('returns UNAVAILABLE immediately when no API key is configured', async () => {
    (env as any).VERIFY_ET_API_KEY = '';
    const fetchMock = jest.fn();
    global.fetch = fetchMock as any;

    expect(verifyEtProvider.isConfigured()).toBe(false);
    const outcome = await verifyEtProvider.submit(
      { bank: 'cbe', reference: 'FT24ABC123' },
      'idem'
    );
    expect(outcome).toMatchObject({ kind: 'PROVIDER_ERROR', code: 'UNAVAILABLE' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends multipart image when the image add-on is enabled', async () => {
    (env as any).VERIFY_ET_IMAGE_PROCESSING = true;
    const fetchMock = jest.fn().mockResolvedValue(
      jsonResponse(200, { data: [{ verified: true, amount: 500, currency: 'ETB' }] })
    );
    global.fetch = fetchMock as any;

    const outcome = await verifyEtProvider.submit(
      {
        bank: 'telebirr',
        reference: 'FT24ABC123',
        settlementAccount: '0911000101',
        screenshot: {
          buffer: Buffer.from([1, 2, 3]),
          mimeType: 'image/jpeg',
          filename: 'receipt.jpg',
        },
      },
      'order-1:attempt-3'
    );

    expect(outcome.kind).toBe('SYNC_RESULT');
    const [, init] = fetchMock.mock.calls[0];
    expect(init.headers['Idempotency-Key']).toBe('order-1:attempt-3');
    expect(init.headers['Content-Type']).toBeUndefined();
    expect(init.body).toBeInstanceOf(FormData);
    const form = init.body as FormData;
    expect(form.get('bank')).toBe('telebirr');
    expect(form.get('reference')).toBe('FT24ABC123');
    expect(form.get('settlementAccount')).toBe('0911000101');
    expect(form.get('image')).toBeTruthy();
  });

  it('falls back to typed reference JSON when the image add-on is disabled', async () => {
    (env as any).VERIFY_ET_IMAGE_PROCESSING = false;
    const fetchMock = jest.fn().mockResolvedValue(
      jsonResponse(200, { data: [{ verified: true, amount: 500, currency: 'ETB' }] })
    );
    global.fetch = fetchMock as any;

    await verifyEtProvider.submit(
      {
        bank: 'telebirr',
        reference: 'FT24ABC123',
        screenshot: {
          buffer: Buffer.from([1, 2, 3]),
          mimeType: 'image/jpeg',
          filename: 'receipt.jpg',
        },
      },
      'order-1:attempt-4'
    );

    const [, init] = fetchMock.mock.calls[0];
    expect(init.headers['Content-Type']).toBe('application/json');
    expect(init.body).not.toBeInstanceOf(FormData);
    expect(JSON.parse(init.body)).toEqual({ bank: 'telebirr', reference: 'FT24ABC123' });
  });

  it('polls GET /api/verify/:requestId', async () => {
    const fetchMock = jest.fn().mockResolvedValue(
      jsonResponse(200, { requestId: 'req_123', status: 'success', data: [{ verified: true }] })
    );
    global.fetch = fetchMock as any;

    const outcome = await verifyEtProvider.getRequest('req_123');

    expect(outcome.kind).toBe('SYNC_RESULT');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://verify.et/api/verify/req_123');
    expect(init.method).toBe('GET');
    expect(init.headers['x-api-key']).toBe('VERIFY_BANK_ET_test');
  });
});
