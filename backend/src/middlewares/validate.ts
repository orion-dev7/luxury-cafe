import { Request, Response, NextFunction } from 'express';
import { ZodSchema, ZodError } from 'zod';
import { ValidationError } from '../utils/errors';

type RequestSource = 'body' | 'query' | 'params';

/**
 * Safely assigns parsed data back onto the request.
 *
 * In Express 5, `req.query` is a read-only accessor (getter-only), so a plain
 * assignment like `req.query = data` throws `Cannot set property query ...`.
 * Fall back to redefining the property when the direct assignment fails.
 */
function assignSource(req: Request, source: RequestSource, data: unknown) {
  try {
    (req as any)[source] = data;
  } catch {
    Object.defineProperty(req, source, {
      value: data,
      writable: true,
      configurable: true,
      enumerable: true,
    });
  }
}

/**
 * Creates a middleware that validates the request against a Zod schema.
 *
 * @param schema  - The Zod schema to validate against
 * @param source  - Which part of the request to validate (defaults to 'body')
 *
 * Why this exists:
 * - Controllers currently do manual `if (!field) return 400` checks
 * - This replaces ALL of them with a single, consistent validation layer
 * - On failure, it throws a ValidationError with field-level error messages
 * - On success, req.body (or query/params) is replaced with parsed data
 *   (Zod strips unknown fields, coerces types, applies defaults)
 */
export const validate = (schema: ZodSchema, source: RequestSource = 'body') => {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      // Routes with no JSON body (empty POSTs, multipart without fields) should
      // validate against an empty object instead of failing on `undefined`.
      const raw =
        source === 'body' && (req.body === undefined || req.body === null)
          ? {}
          : req[source];
      const data = schema.parse(raw);
      // Replace with parsed data so controllers get clean, type-safe values
      assignSource(req, source, data);
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        const fieldErrors: Record<string, string> = {};
        for (const issue of error.issues) {
          const path = issue.path.join('.');
          // Only keep the first error per field (Zod can stack multiple)
          if (!fieldErrors[path]) {
            fieldErrors[path] = issue.message;
          }
        }
        return next(new ValidationError('Validation failed', fieldErrors));
      }
      next(error);
    }
  };
};
