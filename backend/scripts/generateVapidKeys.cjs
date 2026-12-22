#!/usr/bin/env node
/**
 * Generate a VAPID key pair for Web Push.
 *
 * Usage (from backend/):
 *   node scripts/generateVapidKeys.cjs
 *
 * Copy the three printed lines into backend/.env (or the production secret
 * store). Never commit the private key.
 */
const crypto = require('crypto');

const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', {
  namedCurve: 'prime256v1',
});

const publicJwk = publicKey.export({ format: 'jwk' });
const privateJwk = privateKey.export({ format: 'jwk' });

// Web Push expects the uncompressed P-256 point (0x04 || X || Y) and the raw
// 32-byte private scalar, both base64url-encoded.
const rawPublicKey = Buffer.concat([
  Buffer.from([4]),
  Buffer.from(publicJwk.x, 'base64url'),
  Buffer.from(publicJwk.y, 'base64url'),
]).toString('base64url');

console.log(`VAPID_PUBLIC_KEY=${rawPublicKey}`);
console.log(`VAPID_PRIVATE_KEY=${privateJwk.d}`);
console.log('VAPID_SUBJECT=mailto:owner@example.com');
