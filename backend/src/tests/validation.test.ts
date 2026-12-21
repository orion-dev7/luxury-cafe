import request from 'supertest';
import app from '../app';
import { connect, closeDatabase, clearDatabase } from './setup';
import User from '../models/User';
import Organization from '../models/Organization';
import Branch from '../models/Branch';
import Table from '../models/Table';

beforeAll(async () => await connect());
afterAll(async () => await closeDatabase());

describe('Validation & Error Handling', () => {
  let token: string;
  let branchId: string;
  let categoryId: string;

  beforeAll(async () => {
    const organization = await Organization.create({ name: 'Validation Org' });
    const branch = await Branch.create({
      organizationId: organization._id,
      name: 'Validation Branch',
    });
    branchId = branch._id.toString();

    const user = new User({
      name: 'Admin',
      email: 'validation@test.com',
      passwordHash: 'password',
      organizationId: organization._id,
      role: 'OWNER',
    });
    await user.save();

    await Table.create({
      organizationId: organization._id,
      branchId: branch._id,
      tableNumber: 1,
      capacity: 4,
    });
  });

  beforeEach(async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'validation@test.com', password: 'password' });
    token = res.body.data.token;
  });

  it('should reject login with missing password', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'validation@test.com' });

    expect(res.statusCode).toEqual(400);
    expect(res.body.success).toBe(false);
    expect(res.body.fieldErrors.password).toBeDefined();
  });

  it('should reject login with invalid email format', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'not-an-email', password: 'x' });

    expect(res.statusCode).toEqual(400);
    expect(res.body.fieldErrors.email).toBeDefined();
  });

  it('should reject category creation with empty name', async () => {
    const res = await request(app)
      .post('/api/admin/categories')
      .set('Authorization', `Bearer ${token}`)
      .set('x-branch-id', branchId)
      .send({ name: '' });

    expect(res.statusCode).toEqual(400);
    expect(res.body.success).toBe(false);
    expect(res.body.fieldErrors.name).toBeDefined();
  });

  it('should reject category creation with invalid displayOrder type', async () => {
    const res = await request(app)
      .post('/api/admin/categories')
      .set('Authorization', `Bearer ${token}`)
      .set('x-branch-id', branchId)
      .send({ name: 'Drinks', displayOrder: 'abc' });

    expect(res.statusCode).toEqual(400);
    expect(res.body.fieldErrors.displayOrder).toBeDefined();
  });

  it('should reject creating a table with non-integer tableNumber', async () => {
    const res = await request(app)
      .post('/api/admin/tables')
      .set('Authorization', `Bearer ${token}`)
      .set('x-branch-id', branchId)
      .send({ tableNumber: 1.5, capacity: 4 });

    expect(res.statusCode).toEqual(400);
    expect(res.body.success).toBe(false);
  });

  it('should reject setting a negative price on a food', async () => {
    // First create a valid category to have a valid categoryId
    const cat = await request(app)
      .post('/api/admin/categories')
      .set('Authorization', `Bearer ${token}`)
      .set('x-branch-id', branchId)
      .send({ name: 'Foods' });
    categoryId = cat.body.data._id;

    const res = await request(app)
      .post('/api/admin/foods')
      .set('Authorization', `Bearer ${token}`)
      .set('x-branch-id', branchId)
      .send({ name: 'Bad Food', price: -5, categoryId });

    expect(res.statusCode).toEqual(400);
    expect(res.body.fieldErrors.price).toBeDefined();
  });

  it('should reject creating a walk-in order with empty items', async () => {
    const res = await request(app)
      .post('/api/admin/orders/walk-in')
      .set('Authorization', `Bearer ${token}`)
      .set('x-branch-id', branchId)
      .send({ items: [], paymentMethod: 'Cash' });

    expect(res.statusCode).toEqual(400);
    expect(res.body.success).toBe(false);
  });

  it('should return 404 for unknown routes via centralized handler', async () => {
    const res = await request(app)
      .get('/api/nonexistent-route');

    expect(res.statusCode).toEqual(404);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toContain('Route not found');
  });

  it('should return a consistent error shape (success:false)', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: '', password: '' });

    expect(res.statusCode).toEqual(400);
    expect(res.body).toHaveProperty('success', false);
    expect(res.body).toHaveProperty('message');
    expect(res.body).toHaveProperty('fieldErrors');
  });
});