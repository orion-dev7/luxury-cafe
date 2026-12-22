import crypto from 'crypto';

/**
 * Verify.ET signs webhooks as HMAC-SHA256(`timestamp + "." + rawBody`) using
 * the `whsec_...` secret. Accept hex or base64 signatures, with an optional
 * `sha256=` prefix.
 */
export const signVerifyEtWebhook = (
  timestamp: string,
  rawBody: string | Buffer,
  secret: string,
  encoding: 'hex' | 'base64' = 'hex'
): string =>
  crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.`)
    .update(rawBody)
    .digest(encoding);

const safeEqual = (a: string, b: string): boolean => {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
};

export interface VerifyWebhookSignatureInput {
  timestamp: string | undefined;
  signature: string | undefined;
  rawBody: string | Buffer;
  secret: string;
  /** Maximum allowed difference between timestamp and server clock. */
  toleranceSeconds?: number;
  now?: number;
}

export const verifyVerifyEtWebhookSignature = (
  input: VerifyWebhookSignatureInput
): boolean => {
  const { timestamp, signature, rawBody, secret } = input;
  if (!timestamp || !signature || !secret) return false;

  const toleranceMs = (input.toleranceSeconds ?? 15 * 60) * 1000;
  const now = input.now ?? Date.now();
  const numericTs = Number(timestamp);
  if (Number.isFinite(numericTs)) {
    const tsMs = numericTs > 1e12 ? numericTs : numericTs * 1000;
    if (Math.abs(now - tsMs) > toleranceMs) return false;
  } else {
    const parsed = Date.parse(timestamp);
    if (!Number.isFinite(parsed) || Math.abs(now - parsed) > toleranceMs) return false;
  }

  const provided = signature.trim().replace(/^sha256=/i, '');
  const hex = signVerifyEtWebhook(timestamp, rawBody, secret, 'hex');
  const base64 = signVerifyEtWebhook(timestamp, rawBody, secret, 'base64');
  return safeEqual(provided, hex) || safeEqual(provided, base64);
};
