import {
  buildTableUrl,
  createTableToken,
  decryptToken,
  encryptToken,
  generateToken,
  hashToken,
  revealTableToken,
  timingSafeTokenEqual,
} from '../services/tokens';
import { env } from '../config/env';

describe('table tokens', () => {
  it('generates unpredictable URL-safe tokens', () => {
    const a = generateToken();
    const b = generateToken();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(a.length).toBeGreaterThanOrEqual(40);
  });

  it('hashes tokens deterministically as sha-256 hex', () => {
    const token = 'known-token';
    const hash = hashToken(token);
    expect(hash).toBe(hashToken(token));
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toBe(hashToken('other-token'));
  });

  it('compares tokens in constant time and rejects different lengths', () => {
    expect(timingSafeTokenEqual('abc', 'abc')).toBe(true);
    expect(timingSafeTokenEqual('abc', 'abd')).toBe(false);
    expect(timingSafeTokenEqual('abc', 'abcd')).toBe(false);
  });

  it('encrypts and decrypts a token', () => {
    const token = generateToken();
    const encrypted = encryptToken(token);
    expect(encrypted).toMatch(/^v1\./);
    expect(encrypted).not.toContain(token);
    expect(decryptToken(encrypted)).toBe(token);
  });

  it('uses a fresh IV so the same token encrypts differently each time', () => {
    const token = generateToken();
    const first = encryptToken(token);
    const second = encryptToken(token);
    expect(first).not.toBe(second);
    expect(decryptToken(first)).toBe(token);
    expect(decryptToken(second)).toBe(token);
  });

  it('returns null for missing, malformed or tampered ciphertext', () => {
    expect(decryptToken(undefined)).toBeNull();
    expect(decryptToken('')).toBeNull();
    expect(decryptToken('not-a-valid-payload')).toBeNull();
    expect(decryptToken('v2.a.b.c')).toBeNull();

    const encrypted = encryptToken('secret-token');
    const parts = encrypted.split('.');
    const tampered = `${parts[0]}.${parts[1]}.${parts[2]}.${parts[3].slice(0, -1)}A`;
    expect(decryptToken(tampered)).toBeNull();
  });

  it('creates a bundle with matching hash, cipher and recoverable raw token', () => {
    const bundle = createTableToken();
    expect(bundle.tokenHash).toBe(hashToken(bundle.token));
    expect(timingSafeTokenEqual(bundle.token, bundle.token)).toBe(true);
    expect(revealTableToken(bundle.tokenCipher)).toBe(bundle.token);
    expect(revealTableToken(null)).toBeNull();
  });

  it('builds the customer-facing table URL from the public base URL', () => {
    const url = buildTableUrl('bole', 'a+b/c');
    const base = env.PUBLIC_BASE_URL.replace(/\/+$/, '');
    expect(url.startsWith(`${base}/b/bole?t=`)).toBe(true);
    expect(url).toBe(`${base}/b/bole?t=a%2Bb%2Fc`);
  });
});
