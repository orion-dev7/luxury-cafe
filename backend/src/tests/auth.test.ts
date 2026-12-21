import request from 'supertest';
import app from '../app';
import { connect, closeDatabase, clearDatabase } from './setup';
import User from '../models/User';
import Organization from '../models/Organization';

beforeAll(async () => await connect());
afterEach(async () => await clearDatabase());
afterAll(async () => await closeDatabase());

describe('Authentication API', () => {
  let mockAdmin: any;

  beforeEach(async () => {
    // Create an org first (User requires organizationId)
    const organization = await Organization.create({ name: 'Auth Test Org' });
    mockAdmin = {
      name: 'Admin Test',
      email: 'admin@test.com',
      passwordHash: 'password123',
      organizationId: organization._id,
    };
    // Seed user
    const user = new User(mockAdmin);
    await user.save();
  });

  it('should login successfully with correct credentials', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@test.com', password: 'password123' });

    expect(res.statusCode).toEqual(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBeDefined();
    expect(res.body.data.admin.email).toBe('admin@test.com');
  });

  it('should fail login with incorrect password', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@test.com', password: 'wrongpassword' });

    expect(res.statusCode).toEqual(401);
    expect(res.body.success).toBe(false);
  });

  it('should get current user info with valid token', async () => {
    // 1. Login to get token
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@test.com', password: 'password123' });
    
    const token = loginRes.body.data.token;

    // 2. Fetch /me
    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);

    expect(meRes.statusCode).toEqual(200);
    expect(meRes.body.data.email).toBe('admin@test.com');
  });

  it('should deny access without token', async () => {
    const meRes = await request(app)
      .get('/api/auth/me');

    expect(meRes.statusCode).toEqual(401);
  });
});
