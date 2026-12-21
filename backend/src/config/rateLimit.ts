import rateLimit from 'express-rate-limit';

const standardMessage = (retryAfter: number) => ({
  success: false,
  message: 'Too many requests, please try again later',
  retryAfterSeconds: retryAfter,
});

/**
 * In-memory limiters. Good for a single-instance deployment; if the API is
 * ever scaled horizontally these must move to a shared store (Redis).
 */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20, // 20 login attempts per IP per 15 min
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true, // only punish failures (brute force)
  handler: (_req, res) =>
    res.status(429).json(standardMessage(15 * 60)),
});

export const publicPostLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 30, // anonymous POSTs (waiter-call, event tracking, order submit)
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => res.status(429).json(standardMessage(60)),
});

export const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 600, // generous ceiling for the dashboard polling storm
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => res.status(429).json(standardMessage(60)),
});