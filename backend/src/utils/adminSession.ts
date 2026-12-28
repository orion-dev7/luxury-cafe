import { Request, Response } from 'express';
import { env } from '../config/env';

/**
 * Admin sessions are carried in an HttpOnly cookie so page JavaScript (and any
 * XSS payload) cannot read the JWT. The cookie is only sent to the API origin;
 * CORS credentials are restricted to the configured allowlist.
 */
export const ADMIN_SESSION_COOKIE = 'lc_admin_session';

export const parseCookies = (header: string | undefined): Record<string, string> => {
  const cookies: Record<string, string> = {};
  if (!header) return cookies;

  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator <= 0) continue;
    const name = part.slice(0, separator).trim();
    if (!name) continue;
    const raw = part.slice(separator + 1).trim();
    try {
      cookies[name] = decodeURIComponent(raw);
    } catch {
      cookies[name] = raw;
    }
  }
  return cookies;
};

export const getAdminSessionToken = (req: Request): string | undefined => {
  const token = parseCookies(req.headers.cookie)[ADMIN_SESSION_COOKIE];
  return token || undefined;
};

const baseCookieOptions = () => ({
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  sameSite: env.ADMIN_COOKIE_SAMESITE,
  path: '/',
});

export const setAdminSessionCookie = (res: Response, token: string): void => {
  res.cookie(ADMIN_SESSION_COOKIE, token, {
    ...baseCookieOptions(),
    maxAge: env.ADMIN_SESSION_HOURS * 60 * 60 * 1000,
  });
};

export const clearAdminSessionCookie = (res: Response): void => {
  res.clearCookie(ADMIN_SESSION_COOKIE, baseCookieOptions());
};
