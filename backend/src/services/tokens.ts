import crypto from 'crypto';
import { env } from '../config/env';

const TOKEN_BYTES = 32;

const encryptionKey = () =>
  crypto.createHash('sha256').update(`table-token:${env.JWT_SECRET}`).digest();

/** Cryptographically random URL-safe token (32 bytes ≈ 43 chars). */
export const generateToken = (bytes: number = TOKEN_BYTES): string =>
  crypto.randomBytes(bytes).toString('base64url');

/** SHA-256 hex digest — what we store to look up/verify a presented token. */
export const hashToken = (token: string): string =>
  crypto.createHash('sha256').update(token).digest('hex');

export const timingSafeTokenEqual = (a: string, b: string): boolean => {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
};

/**
 * Encrypt the raw table token with AES-256-GCM so the admin can render its QR
 * later without keeping the plaintext token in the database.
 */
export function encryptToken(token: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function decryptToken(payload: string | null | undefined): string | null {
  if (!payload) return null;
  try {
    const [version, ivPart, tagPart, dataPart] = payload.split('.');
    if (version !== 'v1' || !ivPart || !tagPart || !dataPart) return null;
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      encryptionKey(),
      Buffer.from(ivPart, 'base64url')
    );
    decipher.setAuthTag(Buffer.from(tagPart, 'base64url'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataPart, 'base64url')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

export interface TableTokenBundle {
  token: string;
  tokenHash: string;
  tokenCipher: string;
}

export function createTableToken(): TableTokenBundle {
  const token = generateToken();
  return {
    token,
    tokenHash: hashToken(token),
    tokenCipher: encryptToken(token),
  };
}

/** Recover the raw token stored for a table, or null if it cannot be decrypted. */
export const revealTableToken = (tokenCipher?: string | null): string | null =>
  decryptToken(tokenCipher);

/** Customer-facing menu URL encoded in a table QR code. */
export function buildTableUrl(slug: string, token: string): string {
  const base = (env.PUBLIC_BASE_URL || 'http://localhost:4000').replace(/\/+$/, '');
  return `${base}/b/${encodeURIComponent(slug)}?t=${encodeURIComponent(token)}`;
}
