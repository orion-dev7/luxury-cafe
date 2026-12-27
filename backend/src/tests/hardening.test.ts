jest.mock('../services/notify/push', () => ({
  isPushConfigured: jest.fn(() => false),
  getVapidPublicKey: jest.fn(() => ''),
  sendWebPush: jest.fn(async () => ({
    ok: false,
    skipped: true,
    error: 'Web Push is not configured',
  })),
}));

import {
  adminOrdersQuerySchema,
  createPublicOrderSchema,
  notificationEventsQuerySchema,
  notificationListQuerySchema,
  opaqueTokenSchema,
  publicFoodDetailParamSchema,
  publicFoodsQuerySchema,
  publicOrderTokenParamSchema,
  publicTableQuerySchema,
  pushSubscribeSchema,
  pushUnsubscribeSchema,
  reportExportParamSchema,
  reportQuerySchema,
  retryDeliveryParamsSchema,
  sendTestNotificationSchema,
  sseQuerySchema,
  telegramPairingSchema,
} from '../validations';
import Order from '../models/Order';
import PaymentAttempt from '../models/PaymentAttempt';
import NotificationEvent from '../models/NotificationEvent';
import Table from '../models/Table';
import Category from '../models/Category';
import WebhookEvent from '../models/WebhookEvent';
import { errorHandler } from '../middlewares/errorHandler';
import { ForbiddenError } from '../utils/errors';
import { env } from '../config/env';
import { afromessageWebhook } from '../controllers/telegramController';
import { afromessageProvider } from '../services/notify/sms';

const FOOD_ID = '64b7c9a1f2a3b4c5d6e7f801';
const BRANCH_ID = '64b7c9a1f2a3b4c5d6e7f802';
const ORDER_ID = '64b7c9a1f2a3b4c5d6e7f803';
const HEX_40 = 'a'.repeat(40);
const BASE64URL_43 = 'A'.repeat(43);

const validOrder = (overrides: Record<string, unknown> = {}) => ({
  branchSlug: 'bole',
  orderType: 'PICKUP',
  customerName: 'Test Guest',
  customerPhone: '0911234567',
  items: [{ foodId: FOOD_ID, quantity: 1 }],
  clientRequestId: 'req-12345678',
  ...overrides,
});

const makeRes = () => {
  const res: any = { statusCode: 0, body: undefined };
  res.status = jest.fn((code: number) => {
    res.statusCode = code;
    return res;
  });
  res.json = jest.fn((body: unknown) => {
    res.body = body;
    return res;
  });
  return res;
};

const callErrorHandler = (
  err: Error,
  reqOverrides: Record<string, unknown> = {}
) => {
  const res = makeRes();
  const req: any = {
    headers: {},
    method: 'POST',
    originalUrl: '/api/test',
    url: '/api/test',
    ...reqOverrides,
  };
  errorHandler(err, req, res, jest.fn());
  return res;
};

describe('validation hardening', () => {
  it('normalizes customer and delivery phones to +251 format', () => {
    const parsed = createPublicOrderSchema.safeParse(
      validOrder({
        orderType: 'DELIVERY',
        customerPhone: '0911 234 567',
        deliveryAddress: { line1: 'Bole Road', phone: '251911234567' },
      })
    );
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.customerPhone).toBe('+251911234567');
      expect(parsed.data.deliveryAddress?.phone).toBe('+251911234567');
    }
  });

  it('collapses blank optional phones to undefined on QR dine-in orders', () => {
    const parsed = createPublicOrderSchema.safeParse(
      validOrder({
        orderType: 'DINE_IN',
        tableToken: 'a-very-long-table-qr-token-value',
        customerPhone: '   ',
      })
    );
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.customerPhone).toBeUndefined();
  });

  it('caps note lengths and item counts', () => {
    expect(
      createPublicOrderSchema.safeParse(
        validOrder({ items: [{ foodId: FOOD_ID, quantity: 1, notes: 'x'.repeat(301) }] })
      ).success
    ).toBe(false);
    expect(
      createPublicOrderSchema.safeParse(validOrder({ notes: 'x'.repeat(501) })).success
    ).toBe(false);
    expect(
      createPublicOrderSchema.safeParse(
        validOrder({
          items: Array.from({ length: 51 }, () => ({ foodId: FOOD_ID, quantity: 1 })),
        })
      ).success
    ).toBe(false);
  });

  it('strips client-supplied prices and payment fields (tampering)', () => {
    const parsed = createPublicOrderSchema.safeParse(
      validOrder({
        total: 1,
        subtotal: 0,
        vat: 0,
        deliveryFee: 0,
        paidAmount: 0,
        status: 'PAID',
        paymentStatus: 'PAID',
        items: [
          {
            foodId: FOOD_ID,
            quantity: 1,
            price: 1,
            unitPrice: 1,
            subtotal: 1,
          },
        ],
      })
    );
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data).not.toHaveProperty('total');
      expect(parsed.data).not.toHaveProperty('paidAmount');
      expect(parsed.data).not.toHaveProperty('status');
      expect(parsed.data.items[0]).not.toHaveProperty('price');
      expect(parsed.data.items[0]).not.toHaveProperty('unitPrice');
      expect(parsed.data.items[0]).not.toHaveProperty('subtotal');
    }
  });

  it('requires a branch reference and a phone for delivery', () => {
    expect(
      createPublicOrderSchema.safeParse(
        validOrder({ branchSlug: undefined, orderType: 'PICKUP' })
      ).success
    ).toBe(false);
    expect(
      createPublicOrderSchema.safeParse(
        validOrder({
          orderType: 'DELIVERY',
          customerPhone: undefined,
          deliveryAddress: { line1: 'Bole Road' },
        })
      ).success
    ).toBe(false);
  });

  it('validates and coerces admin order list queries', () => {
    const parsed = adminOrdersQuerySchema.safeParse({
      page: '2',
      limit: '25',
      status: 'PAID',
      paymentStatus: 'PAID',
      orderType: 'DELIVERY',
      search: '  abebe ',
      from: '2026-01-02',
      to: '2026-01-03',
      branchId: BRANCH_ID,
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.page).toBe(2);
      expect(parsed.data.limit).toBe(25);
      expect(parsed.data.search).toBe('abebe');
      expect(parsed.data.orderType).toBe('DELIVERY');
    }
    expect(
      adminOrdersQuerySchema.safeParse({ status: 'AWAITING_PAYMENT' }).success
    ).toBe(false);
    expect(
      adminOrdersQuerySchema.safeParse({ from: '2026-02-31' }).success
    ).toBe(false);
    expect(adminOrdersQuerySchema.safeParse({ limit: '500' }).success).toBe(false);
    const blank = adminOrdersQuerySchema.safeParse({ from: '', to: '' });
    expect(blank.success).toBe(true);
    if (blank.success) {
      expect(blank.data.from).toBeUndefined();
      expect(blank.data.to).toBeUndefined();
    }
  });

  it('accepts supported public order token shapes and rejects junk', () => {
    for (const token of [HEX_40, BASE64URL_43, 'demo-order-123456']) {
      expect(publicOrderTokenParamSchema.safeParse({ token }).success).toBe(true);
    }
    expect(publicOrderTokenParamSchema.safeParse({ token: 'short' }).success).toBe(false);
    expect(
      publicOrderTokenParamSchema.safeParse({ token: 'bad token!' }).success
    ).toBe(false);
    expect(
      publicOrderTokenParamSchema.safeParse({ token: 'a'.repeat(501) }).success
    ).toBe(false);
    expect(opaqueTokenSchema.safeParse('a.b').success).toBe(false);
  });

  it('validates public menu query and param schemas', () => {
    expect(
      publicTableQuerySchema.safeParse({ slug: 'bole', t: BASE64URL_43 }).success
    ).toBe(true);
    expect(publicTableQuerySchema.safeParse({ slug: 'bole' }).success).toBe(false);
    expect(
      publicTableQuerySchema.safeParse({ slug: 'bole', t: '<script>' }).success
    ).toBe(false);
    expect(
      publicFoodsQuerySchema.safeParse({
        branchId: BRANCH_ID,
        search: '  burger ',
        availability: 'true',
      })
    ).toMatchObject({ success: true, data: { search: 'burger', availability: 'true' } });
    expect(
      publicFoodsQuerySchema.safeParse({ availability: 'yes' }).success
    ).toBe(false);
    expect(
      publicFoodDetailParamSchema.safeParse({ foodId: 'not-an-id' }).success
    ).toBe(false);
  });

  it('validates notification, SSE and report schemas', () => {
    expect(
      notificationEventsQuerySchema.safeParse({
        limit: '50',
        channel: 'SMS',
        status: 'DEAD',
        type: 'ORDER_PAID',
      }).success
    ).toBe(true);
    expect(
      notificationEventsQuerySchema.safeParse({ status: 'NOPE' }).success
    ).toBe(false);
    expect(
      notificationEventsQuerySchema.safeParse({ channel: 'EMAIL' }).success
    ).toBe(false);
    expect(
      notificationListQuerySchema.safeParse({ unreadOnly: 'true', limit: '100' })
        .success
    ).toBe(true);
    expect(
      notificationListQuerySchema.safeParse({ type: 'NOT_A_TYPE' }).success
    ).toBe(false);

    const testNotification = sendTestNotificationSchema.safeParse({
      channel: 'SMS',
      phone: '0911234567',
      message: 'Hello',
    });
    expect(testNotification.success).toBe(true);
    if (testNotification.success) {
      expect(testNotification.data.phone).toBe('+251911234567');
    }
    expect(sendTestNotificationSchema.safeParse({}).success).toBe(false);
    expect(
      sendTestNotificationSchema.safeParse({ channels: ['SMS', 'BOGUS'] }).success
    ).toBe(false);

    const pairing = telegramPairingSchema.safeParse({ purpose: 'branch' });
    expect(pairing).toMatchObject({ success: true, data: { purpose: 'BRANCH' } });
    expect(telegramPairingSchema.safeParse({ purpose: 'OTHER' }).success).toBe(false);

    expect(
      pushSubscribeSchema.safeParse({
        endpoint: 'https://push.example.com/abc',
        keys: { p256dh: 'key', auth: 'auth' },
      }).success
    ).toBe(true);
    expect(
      pushSubscribeSchema.safeParse({
        endpoint: 'ftp://push.example.com',
        keys: { p256dh: 'key', auth: 'auth' },
      }).success
    ).toBe(false);
    expect(
      pushSubscribeSchema.safeParse({
        endpoint: 'https://push.example.com/abc',
        keys: { p256dh: 'key' },
      }).success
    ).toBe(false);
    expect(pushUnsubscribeSchema.safeParse({ endpoint: '' }).success).toBe(false);

    expect(retryDeliveryParamsSchema.safeParse({ eventId: ORDER_ID, deliveryId: BRANCH_ID }).success).toBe(true);
    expect(
      retryDeliveryParamsSchema.safeParse({ eventId: 'bad', deliveryId: BRANCH_ID })
        .success
    ).toBe(false);

    const sse = sseQuerySchema.safeParse({});
    expect(sse.success).toBe(true);
    if (sse.success) expect(sse.data.ticket).toBeUndefined();
    expect(sseQuerySchema.safeParse({ ticket: 'x'.repeat(501) }).success).toBe(false);

    expect(reportQuerySchema.safeParse({ from: '2026-01-01', to: '2026-01-07' }).success).toBe(true);
    expect(reportQuerySchema.safeParse({ from: '01/01/2026' }).success).toBe(false);
    expect(reportExportParamSchema.safeParse({ type: 'payments' }).success).toBe(true);
    expect(reportExportParamSchema.safeParse({ type: 'pdf' }).success).toBe(false);
  });
});

describe('index declarations', () => {
  const indexEntries = (model: any) =>
    model.schema.indexes().map(([fields, options]: [Record<string, number>, any]) => ({
      fields,
      options: options || {},
    }));

  const hasIndex = (model: any, fields: Record<string, number>, match: (o: any) => boolean = () => true) =>
    indexEntries(model).some(
      (entry: any) =>
        JSON.stringify(entry.fields) === JSON.stringify(fields) && match(entry.options)
    );

  it('declares unique and query indexes on Order', () => {
    expect(hasIndex(Order, { publicToken: 1 }, (o) => o.unique === true)).toBe(true);
    expect(
      hasIndex(Order, { branchId: 1, orderNumber: 1 }, (o) => o.unique === true)
    ).toBe(true);
    expect(
      hasIndex(
        Order,
        { branchId: 1, clientRequestId: 1 },
        (o) =>
          o.unique === true &&
          o.partialFilterExpression?.clientRequestId?.$type === 'string'
      )
    ).toBe(true);
    expect(hasIndex(Order, { createdAt: -1 })).toBe(true);
  });

  it('declares duplicate-receipt and idempotency uniqueness on PaymentAttempt', () => {
    expect(
      hasIndex(
        PaymentAttempt,
        { branchId: 1, bank: 1, reference: 1 },
        (o) =>
          o.unique === true &&
          o.partialFilterExpression?.reference?.$type === 'string'
      )
    ).toBe(true);
    expect(
      hasIndex(
        PaymentAttempt,
        { idempotencyKey: 1 },
        (o) =>
          o.unique === true &&
          o.partialFilterExpression?.idempotencyKey?.$type === 'string'
      )
    ).toBe(true);
  });

  it('declares dedupe, table token and supporting indexes', () => {
    expect(hasIndex(NotificationEvent, { dedupeKey: 1 }, (o) => o.unique === true)).toBe(true);
    expect(
      hasIndex(Table, { tokenHash: 1 }, (o) => o.unique === true && o.sparse === true)
    ).toBe(true);
    expect(hasIndex(Category, { branchId: 1, displayOrder: 1, name: 1 })).toBe(true);
    expect(hasIndex(Category, { branchId: 1, isActive: 1, displayOrder: 1 })).toBe(true);
    expect(hasIndex(WebhookEvent, { receivedAt: -1 })).toBe(true);
  });
});

describe('error hardening', () => {
  it('returns friendly 403 for disallowed CORS origins and AppErrors', () => {
    const res = callErrorHandler(new ForbiddenError('Origin not allowed by CORS policy'));
    expect(res.statusCode).toBe(403);
    expect(res.body).toEqual({
      success: false,
      message: 'Origin not allowed by CORS policy',
    });
  });

  it('maps body-parser errors to 413 and 400', () => {
    const tooLarge: any = new Error('too big');
    tooLarge.type = 'entity.too.large';
    expect(callErrorHandler(tooLarge).statusCode).toBe(413);

    const parseErr: any = new SyntaxError('Unexpected token');
    parseErr.status = 400;
    parseErr.body = '{bad';
    const parsed = callErrorHandler(parseErr);
    expect(parsed.statusCode).toBe(400);
    expect(parsed.body.message).toBe('Invalid request body');
  });

  it('maps Multer errors with route-aware size limits', () => {
    const sizeErr: any = new Error('File too large');
    sizeErr.name = 'MulterError';
    sizeErr.code = 'LIMIT_FILE_SIZE';

    const payment = callErrorHandler(sizeErr, {
      originalUrl: '/api/public/orders/abc123456/payment',
    });
    expect(payment.statusCode).toBe(413);
    expect(payment.body.message).toMatch(/Screenshot.*8 MB/);

    const image = callErrorHandler(sizeErr, {
      originalUrl: '/api/admin/foods/abc123456/image',
    });
    expect(image.statusCode).toBe(413);
    expect(image.body.message).toMatch(/Image.*5 MB/);

    const countErr: any = new Error('Too many');
    countErr.name = 'MulterError';
    countErr.code = 'LIMIT_FILE_COUNT';
    const count = callErrorHandler(countErr);
    expect(count.statusCode).toBe(400);
    expect(count.body.message).toBe('Too many files uploaded');
  });

  it('maps duplicate key errors (including receipt references) to friendly 409s', () => {
    const dupRef: any = new Error('E11000');
    dupRef.code = 11000;
    dupRef.keyValue = { branchId: BRANCH_ID, bank: 'cbe', reference: 'FT24ABC123' };
    const refRes = callErrorHandler(dupRef);
    expect(refRes.statusCode).toBe(409);
    expect(refRes.body.message).toBe(
      'This transaction reference has already been submitted'
    );

    const dupRequest: any = new Error('E11000');
    dupRequest.code = 11000;
    dupRequest.keyValue = { branchId: BRANCH_ID, clientRequestId: 'req-12345678' };
    expect(callErrorHandler(dupRequest).body.message).toBe(
      'This checkout request was already processed'
    );
  });

  it('never leaks stack traces or internal messages in production', () => {
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const err = new Error('mongo connection string password leaked');
      err.stack = 'Error: secret stack trace\n    at handler (/srv/app.js:1:1)';
      const res = callErrorHandler(err);
      expect(res.statusCode).toBe(500);
      expect(res.body).toEqual({ success: false, message: 'Internal server error' });
      const serialized = JSON.stringify(res.body);
      expect(serialized).not.toContain('stack');
      expect(serialized).not.toContain('password');
      expect(serialized).not.toContain('/srv/app.js');
    } finally {
      process.env.NODE_ENV = previous;
    }
  });
});

describe('webhook secret hardening', () => {
  const originalDlrSecret = (env as any).AFROMESSAGE_DLR_SECRET;
  const originalFetch = global.fetch;

  afterEach(() => {
    (env as any).AFROMESSAGE_DLR_SECRET = originalDlrSecret;
    (global as any).fetch = originalFetch;
  });

  it('rejects SMS DLR callbacks without the shared secret when configured', async () => {
    (env as any).AFROMESSAGE_DLR_SECRET = 'dlr-shared-secret';
    const call = async (headers: Record<string, string> = {}, query: Record<string, any> = {}) => {
      const res = makeRes();
      await afromessageWebhook(
        {
          headers,
          query,
          body: Buffer.from('{}'),
        } as any,
        res as any
      );
      return res;
    };

    expect((await call()).statusCode).toBe(401);
    expect((await call({ 'x-afromessage-secret': 'wrong' })).statusCode).toBe(401);
    expect(
      (await call({ 'x-afromessage-secret': 'dlr-shared-secret' })).statusCode
    ).toBe(200);
    expect((await call({}, { secret: 'dlr-shared-secret' })).statusCode).toBe(200);
  });

  it('allows the DLR callback when no secret is configured', async () => {
    (env as any).AFROMESSAGE_DLR_SECRET = '';
    const res = makeRes();
    await afromessageWebhook(
      { headers: {}, query: {}, body: Buffer.from('{}') } as any,
      res as any
    );
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it('appends the DLR secret to the SMS callback URL', async () => {
    const previous = {
      SMS_PROVIDER: env.SMS_PROVIDER,
      AFROMESSAGE_API_KEY: env.AFROMESSAGE_API_KEY,
      AFROMESSAGE_SENDER_ID: env.AFROMESSAGE_SENDER_ID,
      API_BASE_URL: env.API_BASE_URL,
      AFROMESSAGE_DLR_SECRET: (env as any).AFROMESSAGE_DLR_SECRET,
    };
    (env as any).SMS_PROVIDER = 'afromessage';
    (env as any).AFROMESSAGE_API_KEY = 'sms-key';
    (env as any).AFROMESSAGE_SENDER_ID = 'LUXCAFE';
    (env as any).API_BASE_URL = 'https://api.example.com/';
    (env as any).AFROMESSAGE_DLR_SECRET = 's3cret';

    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ acknowledge: 'success', response: { message_id: 'msg-1' } }),
    });
    (global as any).fetch = fetchMock;

    try {
      const result = await afromessageProvider.send({
        to: '+251911234567',
        message: 'Order ready',
      });
      expect(result).toMatchObject({ ok: true, providerMessageId: 'msg-1' });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const body = JSON.parse(fetchMock.mock.calls[0][1].body);
      expect(body.callback).toBe(
        'https://api.example.com/api/webhooks/afromessage?secret=s3cret'
      );
    } finally {
      (env as any).SMS_PROVIDER = previous.SMS_PROVIDER;
      (env as any).AFROMESSAGE_API_KEY = previous.AFROMESSAGE_API_KEY;
      (env as any).AFROMESSAGE_SENDER_ID = previous.AFROMESSAGE_SENDER_ID;
      (env as any).API_BASE_URL = previous.API_BASE_URL;
      (env as any).AFROMESSAGE_DLR_SECRET = previous.AFROMESSAGE_DLR_SECRET;
    }
  });
});
