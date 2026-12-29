jest.mock('../services/notify/push', () => ({
  isPushConfigured: jest.fn(() => false),
  getVapidPublicKey: jest.fn(() => ''),
  sendWebPush: jest.fn(async () => ({
    ok: false,
    skipped: true,
    error: 'Web Push is not configured',
  })),
}));

import request from 'supertest';
import app from '../app';

const ALLOWED_ORIGIN = 'https://admin.example.com';
const DISALLOWED_ORIGIN = 'https://evil.example';

describe('API boundary hardening', () => {
  it('rejects disallowed CORS origins with 403 JSON and allows the allowlist', async () => {
    const previous = process.env.CORS_ORIGINS;
    process.env.CORS_ORIGINS = ALLOWED_ORIGIN;
    let isolatedApp: any;
    try {
      jest.isolateModules(() => {
        isolatedApp = require('../app').default;
      });
    } finally {
      if (previous === undefined) delete process.env.CORS_ORIGINS;
      else process.env.CORS_ORIGINS = previous;
    }

    const denied = await request(isolatedApp)
      .get('/api/health')
      .set('Origin', DISALLOWED_ORIGIN);
    expect(denied.statusCode).toBe(403);
    expect(denied.body).toEqual({
      success: false,
      message: 'Origin not allowed by CORS policy',
    });

    const allowed = await request(isolatedApp)
      .get('/api/health')
      .set('Origin', ALLOWED_ORIGIN);
    expect(allowed.statusCode).toBe(200);
    expect(allowed.headers['access-control-allow-origin']).toBe(ALLOWED_ORIGIN);
    expect(allowed.headers['access-control-allow-credentials']).toBe('true');
  });

  it('rejects malformed public order and quote payloads with field errors', async () => {
    const order = await request(app).post('/api/orders').send({});
    expect(order.statusCode).toBe(400);
    expect(order.body.success).toBe(false);
    expect(order.body.fieldErrors).toBeDefined();

    const quote = await request(app)
      .post('/api/public/orders/quote')
      .send({
        branchSlug: 'bole',
        orderType: 'DINE_IN',
        items: [{ foodId: 'not-an-id', quantity: 1 }],
      });
    expect(quote.statusCode).toBe(400);
    expect(quote.body.fieldErrors['items.0.foodId']).toBeDefined();
  });

  it('validates public menu query and path parameters', async () => {
    const removedTableRoute = await request(app).get('/api/menu/table');
    expect(removedTableRoute.statusCode).toBe(404);

    const foodId = await request(app).get('/api/menu/foods/not-an-object-id');
    expect(foodId.statusCode).toBe(400);

    const availability = await request(app).get('/api/menu/foods?availability=maybe');
    expect(availability.statusCode).toBe(400);

    const menuBranch = await request(app).get('/api/menu?branchId=nope');
    expect(menuBranch.statusCode).toBe(400);
  });

  it('rejects malformed tokens before upload or database access', async () => {
    const payment = await request(app).post(
      '/api/public/orders/bad%20token/payment'
    );
    expect(payment.statusCode).toBe(400);
    expect(payment.body.success).toBe(false);

    const track = await request(app).get('/api/public/orders/bad%20token');
    expect(track.statusCode).toBe(400);
  });

  it('rejects invalid login and admin payloads with JSON errors', async () => {
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'not-an-email', password: '' });
    expect(login.statusCode).toBe(400);
    expect(login.body.success).toBe(false);

    const admin = await request(app).get('/api/admin/orders?status=AWAITING_PAYMENT');
    expect(admin.statusCode).toBe(401);
    expect(admin.body.success).toBe(false);
  });
});
