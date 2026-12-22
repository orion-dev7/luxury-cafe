jest.mock('../services/paymentService', () => ({
  processWebhookPayload: jest.fn().mockResolvedValue({ processed: true, outcome: 'PAID' }),
  markWebhookEventProcessed: jest.fn().mockResolvedValue(undefined),
}));

import WebhookEvent from '../models/WebhookEvent';
import { env } from '../config/env';
import { verifyEtWebhook } from '../controllers/webhookController';
import {
  markWebhookEventProcessed,
  processWebhookPayload,
} from '../services/paymentService';
import { signVerifyEtWebhook } from '../services/verify/webhook';

const originalSecret = env.VERIFY_ET_WEBHOOK_SECRET;

const makeReq = (body: string, overrides: Record<string, string | undefined> = {}) => {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const secret = env.VERIFY_ET_WEBHOOK_SECRET;
  const headers: Record<string, string | undefined> = {
    'x-webhook-timestamp': timestamp,
    'x-webhook-signature': signVerifyEtWebhook(timestamp, body, secret, 'hex'),
    'x-webhook-event-id': 'evt_123',
    ...overrides,
  };
  return {
    body: Buffer.from(body),
    headers,
  } as any;
};

const makeRes = () => {
  const res: any = { statusCode: 200, body: undefined, headersSent: false };
  res.status = jest.fn((code: number) => {
    res.statusCode = code;
    return res;
  });
  res.json = jest.fn((body: unknown) => {
    res.body = body;
    res.headersSent = true;
    return res;
  });
  res.send = jest.fn((body?: unknown) => {
    res.body = body;
    res.headersSent = true;
    return res;
  });
  return res;
};

const flushAsync = () =>
  new Promise<void>((resolve) => {
    setImmediate(() => setImmediate(resolve));
  });

describe('Verify.ET webhook controller', () => {
  beforeEach(() => {
    (env as any).VERIFY_ET_WEBHOOK_SECRET = 'whsec_test_secret';
    jest.spyOn(WebhookEvent, 'create').mockResolvedValue({} as any);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    (processWebhookPayload as jest.Mock).mockClear();
    (markWebhookEventProcessed as jest.Mock).mockClear();
  });

  afterAll(() => {
    (env as any).VERIFY_ET_WEBHOOK_SECRET = originalSecret;
  });

  it('rejects a forged signature with 401 and records nothing', async () => {
    const body = JSON.stringify({ event: 'verification.completed', data: { requestId: 'req_1' } });
    const req = makeReq(body, { 'x-webhook-signature': 'deadbeef' });
    const res = makeRes();

    await verifyEtWebhook(req, res);

    expect(res.statusCode).toBe(401);
    expect(WebhookEvent.create).not.toHaveBeenCalled();
    expect(processWebhookPayload).not.toHaveBeenCalled();
  });

  it('rejects a webhook when the secret is not configured', async () => {
    (env as any).VERIFY_ET_WEBHOOK_SECRET = '';
    const body = JSON.stringify({ event: 'verification.completed' });
    const req = makeReq(body);
    const res = makeRes();

    await verifyEtWebhook(req, res);

    expect(res.statusCode).toBe(401);
    expect(WebhookEvent.create).not.toHaveBeenCalled();
  });

  it('acknowledges with 204 and processes asynchronously for a new event', async () => {
    const body = JSON.stringify({
      event: 'verification.completed',
      data: { requestId: 'req_1', verified: true, amount: 500, currency: 'ETB' },
    });
    const req = makeReq(body, { 'x-webhook-event-id': 'evt_new' });
    const res = makeRes();

    await verifyEtWebhook(req, res);

    expect(res.statusCode).toBe(204);
    expect(WebhookEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: 'verify-et',
        eventId: 'evt_new',
        eventType: 'verification.completed',
      })
    );

    await flushAsync();
    expect(processWebhookPayload).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'verification.completed' })
    );
    expect(markWebhookEventProcessed).toHaveBeenCalledWith('evt_new');
  });

  it('dedupes a replayed event-id with 204 without reprocessing', async () => {
    jest.spyOn(WebhookEvent, 'create').mockRejectedValue({ code: 11000 });
    const body = JSON.stringify({ event: 'verification.completed', data: { requestId: 'req_1' } });
    const req = makeReq(body, { 'x-webhook-event-id': 'evt_replay' });
    const res = makeRes();

    await verifyEtWebhook(req, res);

    expect(res.statusCode).toBe(204);
    expect(WebhookEvent.create).toHaveBeenCalledTimes(1);
    await flushAsync();
    expect(processWebhookPayload).not.toHaveBeenCalled();
  });
});
