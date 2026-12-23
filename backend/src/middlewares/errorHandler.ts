import { Request, Response, NextFunction } from 'express';
import { AppError, ValidationError } from '../utils/errors';
import { reportError } from '../utils/errorReporter';

const MULTER_MESSAGES: Record<string, string> = {
  LIMIT_FILE_COUNT: 'Too many files uploaded',
  LIMIT_UNEXPECTED_FILE: 'Unexpected file upload field',
  LIMIT_FIELD_COUNT: 'Too many form fields',
  LIMIT_FIELD_KEY: 'Form field name is too long',
  LIMIT_FIELD_VALUE: 'Form field value is too large',
  LIMIT_PART_COUNT: 'Too many form parts',
};

const DUPLICATE_FIELD_MESSAGES: Record<string, string> = {
  reference: 'This transaction reference has already been submitted',
  idempotencyKey: 'This payment attempt was already submitted',
  clientRequestId: 'This checkout request was already processed',
  orderNumber: 'An order with that number already exists',
  publicToken: 'Duplicate order token, please try again',
  slug: 'That branch slug is already in use',
  tokenHash: 'Duplicate table token',
  endpoint: 'This device subscription already exists',
  email: 'That email address is already in use',
  dedupeKey: 'Duplicate notification event',
  code: 'That pairing code is already in use',
};

const DUPLICATE_FIELD_PRIORITY = [
  'reference',
  'idempotencyKey',
  'clientRequestId',
  'orderNumber',
  'publicToken',
  'tokenHash',
  'slug',
  'email',
  'endpoint',
  'dedupeKey',
  'code',
];

export const errorHandler = (
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction
) => {
  // If it's our custom AppError (or subclass), use its status code
  if (err instanceof ValidationError) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
      fieldErrors: err.fieldErrors,
    });
  }

  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
    });
  }

  // Body parser errors
  const errorType = (err as any).type;
  if (errorType === 'entity.too.large') {
    return res.status(413).json({
      success: false,
      message: 'Request body is too large',
    });
  }
  if (
    errorType === 'entity.parse.failed' ||
    (err instanceof SyntaxError && (err as any).status === 400 && 'body' in (err as any))
  ) {
    return res.status(400).json({
      success: false,
      message: 'Invalid request body',
    });
  }
  if (errorType === 'encoding.unsupported' || errorType === 'charset.unsupported') {
    return res.status(400).json({
      success: false,
      message: 'Unsupported request encoding',
    });
  }

  // Mongoose validation error (from model validators)
  if (err.name === 'ValidationError') {
    const mongooseErr = err as any;
    const fieldErrors: Record<string, string> = {};
    for (const field in mongooseErr.errors) {
      fieldErrors[field] = mongooseErr.errors[field].message;
    }
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      fieldErrors,
    });
  }

  // Mongoose duplicate key error
  if ((err as any).code === 11000) {
    const keyValue = (err as any).keyValue || {};
    const keys = Object.keys(keyValue);
    const field =
      DUPLICATE_FIELD_PRIORITY.find((candidate) => keys.includes(candidate)) ||
      keys[0] ||
      'field';
    return res.status(409).json({
      success: false,
      message:
        DUPLICATE_FIELD_MESSAGES[field] || `Duplicate value for ${field}`,
    });
  }

  // Mongoose cast error (invalid ObjectId)
  if (err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      message: `Invalid ${(err as any).path}`,
    });
  }

  // Upload errors (multer)
  if (err.name === 'MulterError') {
    const code = (err as any).code;
    const url = req.originalUrl || req.url || '';
    const isPaymentUpload = /\/payment(?:\/|\?|$)/.test(url);
    if (code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        success: false,
        message: isPaymentUpload
          ? 'Screenshot must be 8 MB or smaller'
          : 'Image must be 5 MB or smaller',
      });
    }
    return res.status(400).json({
      success: false,
      message: MULTER_MESSAGES[code] || 'Invalid upload',
    });
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    return res.status(401).json({
      success: false,
      message: 'Invalid token',
    });
  }

  if (err.name === 'TokenExpiredError') {
    return res.status(401).json({
      success: false,
      message: 'Token expired',
    });
  }

  // Unknown error — log it and return generic 500 (never leak stack traces)
  reportError({
    requestId: (req as any).headers?.['x-request-id'],
    method: req.method,
    url: req.originalUrl,
    name: err.name,
    message: err.message,
    stack: err.stack,
  });
  return res.status(500).json({
    success: false,
    message:
      process.env.NODE_ENV === 'production'
        ? 'Internal server error'
        : err.message || 'Internal server error',
  });
};
