import request from 'supertest';
import app from '../app';
import { connect, closeDatabase, clearDatabase } from './setup';
import Organization from '../models/Organization';
import Branch from '../models/Branch';
import User, { UserRole } from '../models/User';
import Order from '../models/Order';
import Table from '../models/Table';

beforeAll(async () => await connect());
afterEach(async () => await clearDatabase());
afterAll(async () => await closeDatabase());

describe('Role authorization matrix (Phase 21/22 hardening)', () => {
  let tokens: Record<string, string> = {};
  let org: any;
  let branch: any;

  const login = async (email: string, password: string) => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email, password });
    expect(res.statusCode).toBe(200);
    return (res.body.data as any).token as string;
  };

  beforeEach(async () => {
    org = await Organization.create({ name: 'Authz Org' });
    branch = await Branch.create({ organizationId: org._id, name: 'Branch 1', taxRate: 0 });

    const roles: Array<{ role: UserRole; branchId?: any }> = [
      { role: UserRole.OWNER },
      { role: UserRole.MANAGER, branchId: branch._id },
      { role: UserRole.CASHIER, branchId: branch._id },
      { role: UserRole.WAITER, branchId: branch._id },
    ];

    const key = (role: UserRole) => role.toLowerCase();
    for (const r of roles) {
      await User.create({
        name: r.role,
        email: `${key(r.role)}@org.com`,
        passwordHash: 'Testpass123',
        role: r.role,
        organizationId: org._id,
        branchId: r.branchId,
      });
    }

    for (const r of roles) {
      tokens[key(r.role)] = await login(`${key(r.role)}@org.com`, 'Testpass123');
    }
  });

  describe('Menu management is OWNER/MANAGER only', () => {
    it('waiter cannot create/update foods', async () => {
      const post = await request(app)
        .post('/api/admin/foods')
        .set('Authorization', `Bearer ${tokens.waiter}`)
        .send({ name: 'X' });
      expect(post.statusCode).toBe(403);

      const patch = await request(app)
        .patch('/api/admin/foods/000000000000000000000000')
        .set('Authorization', `Bearer ${tokens.waiter}`)
        .send({ name: 'X' });
      expect(patch.statusCode).toBe(403);
    });

    it('owner passes food guard (fails later on validation, not 403)', async () => {
      const res = await request(app)
        .post('/api/admin/foods')
        .set('Authorization', `Bearer ${tokens.owner}`)
        .send({});
      expect(res.statusCode).not.toBe(403);
    });

    it('categories: reads open to waiter, writes are manager duties', async () => {
      const read = await request(app)
        .get('/api/admin/categories')
        .set('Authorization', `Bearer ${tokens.waiter}`);
      expect(read.statusCode).toBe(200);

      const write = await request(app)
        .post('/api/admin/categories')
        .set('Authorization', `Bearer ${tokens.waiter}`)
        .send({ name: 'Burgers' });
      expect(write.statusCode).toBe(403);
    });

    it('promotions are manager duties', async () => {
      const res = await request(app)
        .post('/api/admin/promotions')
        .set('Authorization', `Bearer ${tokens.cashier}`)
        .send({ title: 'Buy one' });
      expect(res.statusCode).toBe(403);
    });

    it('settings: reads open, mutations are manager duties', async () => {
      const read = await request(app)
        .get('/api/admin/settings')
        .set('Authorization', `Bearer ${tokens.waiter}`);
      expect(read.statusCode).toBe(200);

      const write = await request(app)
        .patch('/api/admin/settings')
        .set('Authorization', `Bearer ${tokens.waiter}`)
        .send({ name: 'Hacked' });
      expect(write.statusCode).toBe(403);
    });
  });

  describe('QR codes are OWNER/MANAGER only', () => {
    it('waiter/cashier fully blocked from QR', async () => {
      for (const role of ['waiter', 'cashier']) {
        const read = await request(app)
          .get('/api/admin/qrcode')
          .set('Authorization', `Bearer ${tokens[role]}`);
        expect(read.statusCode).toBe(403);

        const write = await request(app)
          .post('/api/admin/qrcode')
          .set('Authorization', `Bearer ${tokens[role]}`)
          .send({ menuUrl: 'http://x' });
        expect(write.statusCode).toBe(403);
      }
    });

    it('owner/managers can call generation guard (not 403)', async () => {
      const res = await request(app)
        .post('/api/admin/qrcode')
        .set('Authorization', `Bearer ${tokens.owner}`)
        .send({ menuUrl: 'http://localhost:4000' });
      expect(res.statusCode).not.toBe(403);
    });
  });

  describe('Analytics are scoped', () => {
    it('aggregate analytics are OWNER/MANAGER/CASHIER only', async () => {
      const res = await request(app)
        .get('/api/admin/analytics')
        .set('Authorization', `Bearer ${tokens.waiter}`);
      expect(res.statusCode).toBe(403);
    });

    it('cashier-performance blocked for waiter', async () => {
      const res = await request(app)
        .get('/api/admin/analytics/cashier-performance')
        .set('Authorization', `Bearer ${tokens.waiter}`);
      expect(res.statusCode).toBe(403);
    });

    it('cashier may read cashier-performance', async () => {
      const res = await request(app)
        .get('/api/admin/analytics/cashier-performance')
        .set('Authorization', `Bearer ${tokens.cashier}`);
      expect(res.statusCode).toBe(200);
    });

    it('waiters may read their own performance/history endpoints', async () => {
      const perf = await request(app)
        .get('/api/admin/analytics/waiter-performance')
        .set('Authorization', `Bearer ${tokens.waiter}`)
        .query({ waiterId: '000000000000000000000000', range: 'TODAY' });
      expect(perf.statusCode).toBe(200);

      const history = await request(app)
        .get('/api/admin/analytics/waiter-orders')
        .set('Authorization', `Bearer ${tokens.waiter}`)
        .query({ waiterId: '000000000000000000000000', range: 'TODAY' });
      expect(history.statusCode).toBe(200);
    });
  });

  describe('Order admin actions gated off waiters', () => {
    const fakeId = '000000000000000000000000';

    it('bulk-cancel, split, void-approve, re-assign are blocked for waiters', async () => {
      const bulk = await request(app)
        .post('/api/admin/orders/bulk-cancel')
        .set('Authorization', `Bearer ${tokens.waiter}`)
        .send({ orderIds: [fakeId] });
      expect(bulk.statusCode).toBe(403);

      const split = await request(app)
        .post(`/api/admin/orders/${fakeId}/split`)
        .set('Authorization', `Bearer ${tokens.waiter}`)
        .send({ mode: 'amount' });
      expect(split.statusCode).toBe(403);

      const voidApprove = await request(app)
        .post(`/api/admin/orders/${fakeId}/items/${fakeId}/approve-void`)
        .set('Authorization', `Bearer ${tokens.waiter}`);
      expect(voidApprove.statusCode).toBe(403);

      const assign = await request(app)
        .post(`/api/admin/orders/${fakeId}/assign-waiter`)
        .set('Authorization', `Bearer ${tokens.waiter}`)
        .send({ waiterId: fakeId });
      expect(assign.statusCode).toBe(403);
    });

    it('owner can reach these guards (validation errors, not 403)', async () => {
      const bulk = await request(app)
        .post('/api/admin/orders/bulk-cancel')
        .set('Authorization', `Bearer ${tokens.owner}`)
        .send({});
      expect(bulk.statusCode).not.toBe(403);
    });

    it('waiter keeps happy-path powers (submit/complete reach handlers)', async () => {
      const complete = await request(app)
        .post(`/api/admin/orders/${fakeId}/complete`)
        .set('Authorization', `Bearer ${tokens.waiter}`)
        .send({});
      expect(complete.statusCode).not.toBe(403);
    });
  });

  describe('Public endpoint hardening', () => {
    it('public order GET no longer leaks customer PII', async () => {
      const order = await Order.create({
        organizationId: org._id,
        branchId: branch._id,
        customerName: 'Alice Smith',
        customerPhone: '+251911223344',
        tableNumber: '7',
        orderType: 'DINE_IN',
        status: 'SUBMITTED',
        total: 450,
        items: [],
      });

      const res = await request(app).get(`/api/orders/${order._id}`);
      expect(res.statusCode).toBe(200);
      expect(res.body.data.customerName).toBeUndefined();
      expect(res.body.data.customerPhone).toBeUndefined();
    });

    it('public waiter-call no longer auto-creates tables', async () => {
      const before = await Table.countDocuments({});
      const res = await request(app)
        .post('/api/waiter-call')
        .send({ tableNumber: 999 });
      expect(res.statusCode).toBe(404);
      expect(await Table.countDocuments({})).toBe(before);
    });
  });

  describe('Rate limiting', () => {
    it('rejects a login brute-force burst with 429', async () => {
      let last: request.Response;
      for (let i = 0; i < 21; i++) {
        last = await request(app)
          .post('/api/auth/login')
          .send({ email: 'nobody@org.com', password: 'wrong' });
      }
      expect(last!.statusCode).toBe(429);
    });
  });
});