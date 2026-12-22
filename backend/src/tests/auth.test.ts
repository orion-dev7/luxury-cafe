import request from 'supertest';
import app from '../app';
import { connect, closeDatabase, clearDatabase } from './setup';
import User, { UserRole } from '../models/User';

beforeAll(async () => await connect());
afterEach(async () => await clearDatabase());
afterAll(async () => await closeDatabase());

describe('Authentication API', () => {
  beforeEach(async () => {
    await User.create({
      name: 'Admin Test',
      email: 'admin@test.com',
      passwordHash: 'password123',
      role: UserRole.OWNER,
      branchIds: [],
    });
  });

  it('logs in with correct credentials', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@test.com', password: 'password123' });

    expect(res.statusCode).toEqual(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBeDefined();
    expect(res.body.data.admin.email).toBe('admin@test.com');
    expect(res.body.data.admin.role).toBe('OWNER');
    expect(Array.isArray(res.body.data.admin.branchIds)).toBe(true);
  });

  it('fails login with incorrect password', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@test.com', password: 'wrongpassword' });

    expect(res.statusCode).toEqual(401);
    expect(res.body.success).toBe(false);
  });

  it('returns the current user with a valid token', async () => {
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@test.com', password: 'password123' });

    const token = loginRes.body.data.token;

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);

    expect(meRes.statusCode).toEqual(200);
    expect(meRes.body.data.email).toBe('admin@test.com');
  });

  it('denies access without a token', async () => {
    const meRes = await request(app).get('/api/auth/me');
    expect(meRes.statusCode).toEqual(401);
  });
});
