import request from 'supertest';
import app from '../app';
import { connect, closeDatabase, clearDatabase } from './setup';
import User, { UserRole } from '../models/User';
import Branch from '../models/Branch';
import Table from '../models/Table';

beforeAll(async () => await connect());
afterEach(async () => await clearDatabase());
afterAll(async () => await closeDatabase());

const sessionCookieOf = (res: request.Response): string => {
  const raw = res.headers['set-cookie'] as unknown;
  const cookies = Array.isArray(raw) ? raw : raw ? [String(raw)] : [];
  const session = cookies.find((cookie) => cookie.startsWith('lc_admin_session='));
  if (!session) throw new Error('Expected admin session cookie');
  return session.split(';')[0];
};

describe('Validation & Error Handling', () => {
  let sessionCookie: string;
  let branchId: string;
  let categoryId: string;

  beforeEach(async () => {
    const branch = await Branch.create({
      name: 'Validation Branch',
      slug: 'validation-branch',
      taxRate: 15,
    });
    branchId = branch._id.toString();

    await User.create({
      name: 'Admin',
      email: 'validation@test.com',
      passwordHash: 'password123',
      role: UserRole.OWNER,
      branchIds: [],
    });

    await Table.create({
      branchId: branch._id,
      tableNumber: 1,
      capacity: 4,
    });

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'validation@test.com', password: 'password123' });
    sessionCookie = sessionCookieOf(res);
  });

  it('rejects login with missing password', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'validation@test.com' });

    expect(res.statusCode).toEqual(400);
    expect(res.body.success).toBe(false);
    expect(res.body.fieldErrors.password).toBeDefined();
  });

  it('rejects login with invalid email format', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'not-an-email', password: 'x' });

    expect(res.statusCode).toEqual(400);
    expect(res.body.fieldErrors.email).toBeDefined();
  });

  it('rejects category creation with empty name', async () => {
    const res = await request(app)
      .post('/api/admin/categories')
      .set('Cookie', sessionCookie)
      .set('x-branch-id', branchId)
      .send({ name: '' });

    expect(res.statusCode).toEqual(400);
    expect(res.body.success).toBe(false);
    expect(res.body.fieldErrors.name).toBeDefined();
  });

  it('rejects category creation with invalid displayOrder type', async () => {
    const res = await request(app)
      .post('/api/admin/categories')
      .set('Cookie', sessionCookie)
      .set('x-branch-id', branchId)
      .send({ name: 'Drinks', displayOrder: 'abc' });

    expect(res.statusCode).toEqual(400);
    expect(res.body.fieldErrors.displayOrder).toBeDefined();
  });

  it('rejects creating a table with non-integer tableNumber', async () => {
    const res = await request(app)
      .post('/api/admin/tables')
      .set('Cookie', sessionCookie)
      .set('x-branch-id', branchId)
      .send({ tableNumber: 1.5, capacity: 4 });

    expect(res.statusCode).toEqual(400);
    expect(res.body.success).toBe(false);
  });

  it('rejects a negative food price', async () => {
    const cat = await request(app)
      .post('/api/admin/categories')
      .set('Cookie', sessionCookie)
      .set('x-branch-id', branchId)
      .send({ name: 'Foods' });
    categoryId = cat.body.data._id;

    const res = await request(app)
      .post('/api/admin/foods')
      .set('Cookie', sessionCookie)
      .set('x-branch-id', branchId)
      .send({ name: 'Bad Food', price: -5, categoryId });

    expect(res.statusCode).toEqual(400);
    expect(res.body.fieldErrors.price).toBeDefined();
  });

  it('rejects a public order with no items', async () => {
    const res = await request(app)
      .post('/api/orders')
      .send({ branchSlug: 'validation-branch', customerName: 'Test', items: [] });

    expect(res.statusCode).toEqual(400);
    expect(res.body.success).toBe(false);
  });

  it('returns 404 for unknown routes via centralized handler', async () => {
    const res = await request(app).get('/api/nonexistent-route');

    expect(res.statusCode).toEqual(404);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toContain('Route not found');
  });

  it('returns a consistent error shape (success:false)', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: '', password: '' });

    expect(res.statusCode).toEqual(400);
    expect(res.body).toHaveProperty('success', false);
    expect(res.body).toHaveProperty('message');
    expect(res.body).toHaveProperty('fieldErrors');
  });
});
