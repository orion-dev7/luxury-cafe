import { Response } from 'express';
import {
  ADMIN_SESSION_COOKIE,
  clearAdminSessionCookie,
  parseCookies,
  setAdminSessionCookie,
} from '../utils/adminSession';
import { validateProductionConfig } from '../config/startupChecks';

const fakeResponse = () => {
  const cookie = jest.fn();
  const clearCookie = jest.fn();
  return {
    res: { cookie, clearCookie } as unknown as Response,
    cookie,
    clearCookie,
  };
};

describe('admin session cookie helpers', () => {
  it('parses cookie headers safely', () => {
    expect(parseCookies(undefined)).toEqual({});
    expect(
      parseCookies(`a=1; ${ADMIN_SESSION_COOKIE}=abc.def.ghi; empty=; bad=%E0%A4%A`)
    ).toEqual({
      a: '1',
      [ADMIN_SESSION_COOKIE]: 'abc.def.ghi',
      empty: '',
      bad: '%E0%A4%A',
    });
  });

  it('sets an HttpOnly SameSite cookie with a bounded lifetime', () => {
    const { res, cookie } = fakeResponse();
    setAdminSessionCookie(res, 'token-value');
    expect(cookie).toHaveBeenCalledTimes(1);
    const [name, value, options] = cookie.mock.calls[0];
    expect(name).toBe(ADMIN_SESSION_COOKIE);
    expect(value).toBe('token-value');
    expect(options).toMatchObject({
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: false,
    });
    expect(options.maxAge).toBeGreaterThan(0);
  });

  it('clears the cookie with matching base options', () => {
    const { res, clearCookie } = fakeResponse();
    clearAdminSessionCookie(res);
    expect(clearCookie).toHaveBeenCalledWith(
      ADMIN_SESSION_COOKIE,
      expect.objectContaining({ httpOnly: true, sameSite: 'lax', path: '/' })
    );
  });
});

describe('production startup configuration guard', () => {
  const strongSecret = 's'.repeat(48);

  it('allows development/test configs without production requirements', () => {
    expect(
      validateProductionConfig({
        NODE_ENV: 'development',
        JWT_SECRET: 'dev-secret-do-not-use-in-prod',
        CORS_ORIGINS: '',
      })
    ).toEqual([]);
  });

  it('rejects weak secrets and missing/invalid CORS allowlists in production', () => {
    const missingCors = validateProductionConfig({
      NODE_ENV: 'production',
      JWT_SECRET: strongSecret,
      CORS_ORIGINS: '',
    });
    expect(missingCors).toHaveLength(1);
    expect(missingCors[0]).toMatch(/CORS_ORIGINS is required/);

    const weakSecret = validateProductionConfig({
      NODE_ENV: 'production',
      JWT_SECRET: 'change-me-to-a-long-random-string',
      CORS_ORIGINS: 'https://menu.example.com',
    });
    expect(weakSecret).toHaveLength(1);
    expect(weakSecret[0]).toMatch(/JWT_SECRET/);

    const badOrigins = validateProductionConfig({
      NODE_ENV: 'production',
      JWT_SECRET: strongSecret,
      CORS_ORIGINS: '*, menu.example.com/path',
    });
    expect(badOrigins.length).toBe(2);
  });

  it('accepts a strong secret and comma-separated origins', () => {
    expect(
      validateProductionConfig({
        NODE_ENV: 'production',
        JWT_SECRET: strongSecret,
        CORS_ORIGINS:
          'https://menu.example.com, https://admin.example.com/',
      })
    ).toEqual([]);
  });
});
