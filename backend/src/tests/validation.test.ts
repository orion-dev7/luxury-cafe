import request from 'supertest';
import app from '../app';
import { connect, closeDatabase, clearDatabase } from './setup';
import User, { UserRole } from '../models/User';
import Branch from '../models/Branch';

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

  it('returns one QR code per branch pointing at its public menu', async () => {
    const res = await request(app)
      .get(`/api/admin/branches/${branchId}/qr`)
      .set('Cookie', sessionCookie)
      .set('x-branch-id', branchId);

    expect(res.statusCode).toEqual(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.url).toContain('/b/validation-branch');
    expect(res.body.data.qrDataUrl).toMatch(/^data:image\/png;base64,/);
  });

  it('rejects a dine-in order with a non-integer table number', async () => {
    const res = await request(app)
      .post('/api/orders')
      .send({
        branchSlug: 'validation-branch',
        orderType: 'DINE_IN',
        customerName: 'Test',
        customerPhone: '+251911234567',
        tableNumber: 1.5,
        items: [{ foodId: '64b7c9a1f2a3b4c5d6e7f801', quantity: 1 }],
      });

    expect(res.statusCode).toEqual(400);
    expect(res.body.success).toBe(false);
    expect(res.body.fieldErrors.tableNumber).toBeDefined();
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

  it('saves settings with blank optional fields and clears existing values', async () => {
    const basePayload = {
      name: 'Validation Branch Updated',
      nameAm: '',
      nameOm: '',
      tin: '',
      description: '',
      address: '',
      phone: '',
      email: '',
      websiteUrl: '',
      operatingHours: '',
      taxRate: 15,
      isOpen: true,
      isAcceptingOrders: true,
      settings: {
        primaryColor: '#123456',
        secondaryColor: '#654321',
        printProfile: {
          paperWidth: 80,
          showLogo: true,
          itemNameLanguage: 'en',
        },
      },
      openingHours: [],
      socialLinks: [],
      paymentAccounts: [],
      deliveryEnabled: false,
      deliveryHours: '',
      telegramGroupId: '',
      deliveryZones: [],
    };

    // The settings form always sends blank optional fields.
    const first = await request(app)
      .patch('/api/admin/settings')
      .set('Cookie', sessionCookie)
      .set('x-branch-id', branchId)
      .send(basePayload);
    expect(first.statusCode).toBe(200);
    expect(first.body.data.name).toBe('Validation Branch Updated');
    expect(first.body.data.settings.primaryColor).toBe('#123456');
    expect(first.body.data.email).toBe('');

    const filled = await request(app)
      .patch('/api/admin/settings')
      .set('Cookie', sessionCookie)
      .set('x-branch-id', branchId)
      .send({
        ...basePayload,
        email: 'branch@example.com',
        websiteUrl: 'https://example.com',
      });
    expect(filled.statusCode).toBe(200);
    expect(filled.body.data.email).toBe('branch@example.com');
    expect(filled.body.data.websiteUrl).toBe('https://example.com');

    // Clearing an optional value persists instead of being rejected or ignored.
    const cleared = await request(app)
      .patch('/api/admin/settings')
      .set('Cookie', sessionCookie)
      .set('x-branch-id', branchId)
      .send({ ...basePayload, email: '', websiteUrl: '' });
    expect(cleared.statusCode).toBe(200);
    expect(cleared.body.data.email).toBe('');
    expect(cleared.body.data.websiteUrl).toBeUndefined();

    const saved = await Branch.findById(branchId).lean();
    expect(saved?.email).toBe('');
    expect(saved?.websiteUrl).toBe('');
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
