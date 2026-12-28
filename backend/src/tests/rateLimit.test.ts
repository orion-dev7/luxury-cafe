jest.mock('../services/notify/push', () => ({
  isPushConfigured: jest.fn(() => false),
  getVapidPublicKey: jest.fn(() => ''),
  sendWebPush: jest.fn(async () => ({
    ok: false,
    skipped: true,
    error: 'Web Push is not configured',
  })),
}));

import express from 'express';
import request from 'supertest';
import {
  orderCreateLimiter,
  paymentSubmitLimiter,
  screenshotUploadLimiter,
  trackingLookupLimiter,
  cancelRequestLimiter,
  webhookLimiter,
} from '../config/rateLimit';

const buildApp = (limiter: any) => {
  const app = express();
  app.get('/', limiter, (_req, res) => {
    res.status(200).json({ success: true });
  });
  return app;
};

const hitUntilLimited = async (app: express.Express, allowed: number) => {
  for (let i = 0; i < allowed; i++) {
    const res = await request(app).get('/');
    expect(res.statusCode).toBe(200);
  }
  return request(app).get('/');
};

describe('rate limiters', () => {
  it('allows 30 order-create requests per minute then returns 429', async () => {
    const limited = await hitUntilLimited(buildApp(orderCreateLimiter), 30);
    expect(limited.statusCode).toBe(429);
    expect(limited.body).toMatchObject({
      success: false,
      message: 'Too many requests, please try again later',
      retryAfterSeconds: 60,
    });
  });

  it('allows 60 tracking lookups per minute then returns 429', async () => {
    const limited = await hitUntilLimited(buildApp(trackingLookupLimiter), 60);
    expect(limited.statusCode).toBe(429);
    expect(limited.body.retryAfterSeconds).toBe(60);
  });

  it('allows 20 screenshot uploads per 15 minutes then returns 429', async () => {
    const limited = await hitUntilLimited(buildApp(screenshotUploadLimiter), 20);
    expect(limited.statusCode).toBe(429);
    expect(limited.body.retryAfterSeconds).toBe(900);
  });

  it('allows 10 payment submissions per minute then returns 429', async () => {
    const limited = await hitUntilLimited(buildApp(paymentSubmitLimiter), 10);
    expect(limited.statusCode).toBe(429);
    expect(limited.body.retryAfterSeconds).toBe(60);
  });

  it('allows 10 customer cancel requests per 15 minutes then returns 429', async () => {
    const limited = await hitUntilLimited(buildApp(cancelRequestLimiter), 10);
    expect(limited.statusCode).toBe(429);
    expect(limited.body).toMatchObject({
      success: false,
      message: 'Too many requests, please try again later',
      retryAfterSeconds: 900,
    });
  });

  it('allows 300 webhook posts per minute then returns 429', async () => {
    const limited = await hitUntilLimited(buildApp(webhookLimiter), 300);
    expect(limited.statusCode).toBe(429);
    expect(limited.body.retryAfterSeconds).toBe(60);
  });
});

describe('rate limiter wiring', () => {
  it('shares the order-create budget across /api/orders and /api/public/orders', async () => {
    let app: any;
    jest.isolateModules(() => {
      app = require('../app').default;
    });

    for (let i = 0; i < 15; i++) {
      const res = await request(app)
        .post('/api/orders')
        .send({});
      expect(res.statusCode).toBe(400);
    }
    for (let i = 0; i < 15; i++) {
      const res = await request(app)
        .post('/api/public/orders/quote')
        .send({});
      expect(res.statusCode).toBe(400);
    }
    const limited = await request(app)
      .post('/api/public/orders')
      .send({});
    expect(limited.statusCode).toBe(429);
  });

  it('rate limits webhook bursts after 300 requests', async () => {
    let app: any;
    jest.isolateModules(() => {
      app = require('../app').default;
    });

    for (let i = 0; i < 300; i++) {
      const res = await request(app)
        .post('/api/webhooks/afromessage')
        .set('Content-Type', 'application/json')
        .send('{}');
      expect(res.statusCode).toBe(200);
    }
    const limited = await request(app)
      .post('/api/webhooks/afromessage')
      .set('Content-Type', 'application/json')
      .send('{}');
    expect(limited.statusCode).toBe(429);
  });
});
