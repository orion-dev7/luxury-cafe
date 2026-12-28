import rateLimit from 'express-rate-limit';

const standardMessage = (retryAfter: number) => ({
  success: false,
  message: 'Too many requests, please try again later',
  retryAfterSeconds: retryAfter,
});

const createLimiter = (windowMs: number, max: number) =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) =>
      res.status(429).json(standardMessage(Math.ceil(windowMs / 1000))),
  });

/**
 * In-memory limiters. Good for a single-instance deployment; if the API is
 * ever scaled horizontally these must move to a shared store (Redis).
 */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  handler: (_req, res) => res.status(429).json(standardMessage(15 * 60)),
});

/** Public order quote + create (shared budget per IP across both aliases). */
export const orderCreateLimiter = createLimiter(60 * 1000, 30);

/** Public payment-reference submission (per IP). */
export const paymentSubmitLimiter = createLimiter(60 * 1000, 10);

/** Receipt screenshot uploads before Multer buffers the file (per IP). */
export const screenshotUploadLimiter = createLimiter(15 * 60 * 1000, 20);

/** Public order tracking lookups by opaque token (per IP). */
export const trackingLookupLimiter = createLimiter(60 * 1000, 60);

/** Public customer cancellation requests by opaque order token (per IP). */
export const cancelRequestLimiter = createLimiter(15 * 60 * 1000, 10);

/** Provider webhooks: loose ceiling to survive bursts while blocking abuse. */
export const webhookLimiter = createLimiter(60 * 1000, 300);

export const apiLimiter = createLimiter(60 * 1000, 600);
