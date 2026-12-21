import { Request, Response, NextFunction } from 'express';
import { randomUUID } from 'node:crypto';

/**
 * Structured request logging with a correlation request id.
 *
 * Emits one JSON line per request at response finish with no bodies or
 * secrets attached, so access patterns are greppable and aggregatable
 * (jq, Loki, etc.) without leaking customer or auth data.
 */
export const requestLogger = (req: Request, res: Response, next: NextFunction) => {
  // Keep the test output clean — supertest exercises the full stack heavily.
  if (process.env.NODE_ENV === 'test') {
    return next();
  }

  const requestId = (req.headers['x-request-id'] as string) || randomUUID();
  res.setHeader('x-request-id', requestId);

  const startedAt = process.hrtime.bigint();

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    const status = res.statusCode;

    console.log(
      JSON.stringify({
        time: new Date().toISOString(),
        level: status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info',
        msg: 'request',
        requestId,
        method: req.method,
        url: req.originalUrl,
        status,
        durationMs: Math.round(durationMs * 10) / 10,
        ip: req.ip,
      }),
    );
  });

  next();
};