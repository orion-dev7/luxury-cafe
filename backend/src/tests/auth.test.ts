import request from 'supertest';
import app from '../app';
import { connect, closeDatabase, clearDatabase } from './setup';
import User, { UserRole } from '../models/User';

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

  it('logs in with correct credentials and sets an HttpOnly session cookie', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@test.com', password: 'password123' });

    expect(res.statusCode).toEqual(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.admin.email).toBe('admin@test.com');
    expect(res.body.data.admin.role).toBe('OWNER');
    expect(Array.isArray(res.body.data.admin.branchIds)).toBe(true);
    // The JWT must never be exposed to page JavaScript.
    expect(res.body.data.token).toBeUndefined();

    const raw = res.headers['set-cookie'] as unknown;
    const cookies = Array.isArray(raw) ? raw : raw ? [String(raw)] : [];
    const session = cookies.find((cookie) => cookie.startsWith('lc_admin_session='));
    expect(session).toBeDefined();
    expect(session).toMatch(/HttpOnly/i);
    expect(session).toMatch(/SameSite=Lax/i);
  });

  it('fails login with incorrect password', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@test.com', password: 'wrongpassword' });

    expect(res.statusCode).toEqual(401);
    expect(res.body.success).toBe(false);
  });

  it('returns the current user with a valid session cookie', async () => {
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@test.com', password: 'password123' });
    const cookie = sessionCookieOf(loginRes);

    const meRes = await request(app).get('/api/auth/me').set('Cookie', cookie);

    expect(meRes.statusCode).toEqual(200);
    expect(meRes.body.data.email).toBe('admin@test.com');
  });

  it('denies access without a token', async () => {
    const meRes = await request(app).get('/api/auth/me');
    expect(meRes.statusCode).toEqual(401);
  });

  it('revokes the session on logout and clears the cookie', async () => {
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@test.com', password: 'password123' });
    const cookie = sessionCookieOf(loginRes);

    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', cookie);
    expect(logoutRes.statusCode).toEqual(200);
    expect(String(logoutRes.headers['set-cookie'])).toMatch(/lc_admin_session=;/);

    // Replaying the old cookie must fail even if the client kept it.
    const meRes = await request(app).get('/api/auth/me').set('Cookie', cookie);
    expect(meRes.statusCode).toEqual(401);
  });

  it('revokes old sessions on password change and keeps the current one valid', async () => {
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@test.com', password: 'password123' });
    const oldCookie = sessionCookieOf(loginRes);

    const changeRes = await request(app)
      .patch('/api/auth/password')
      .set('Cookie', oldCookie)
      .send({ currentPassword: 'password123', newPassword: 'newpassword456' });
    expect(changeRes.statusCode).toEqual(200);
    const newCookie = sessionCookieOf(changeRes);

    const oldSession = await request(app)
      .get('/api/auth/me')
      .set('Cookie', oldCookie);
    expect(oldSession.statusCode).toEqual(401);

    const currentSession = await request(app)
      .get('/api/auth/me')
      .set('Cookie', newCookie);
    expect(currentSession.statusCode).toEqual(200);
  });

  it('rejects an incorrect current password with an identifiable code', async () => {
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@test.com', password: 'password123' });
    const cookie = sessionCookieOf(loginRes);

    const changeRes = await request(app)
      .patch('/api/auth/password')
      .set('Cookie', cookie)
      .send({ currentPassword: 'wrongpassword', newPassword: 'newpassword456' });

    expect(changeRes.statusCode).toEqual(401);
    expect(changeRes.body).toMatchObject({
      success: false,
      code: 'INVALID_CURRENT_PASSWORD',
    });

    // The old password must still work and the session must stay valid.
    const loginAgain = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@test.com', password: 'password123' });
    expect(loginAgain.statusCode).toEqual(200);
    const meRes = await request(app).get('/api/auth/me').set('Cookie', cookie);
    expect(meRes.statusCode).toEqual(200);
  });
});
