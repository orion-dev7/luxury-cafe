import { Request, Response, NextFunction } from 'express';
import { AppError, ValidationError } from '../utils/errors';
import { reportError } from '../utils/errorReporter';

export const errorHandler = (
  err: Error,
  _req: Request,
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
    const field = Object.keys((err as any).keyValue || {})[0] || 'field';
    return res.status(409).json({
      success: false,
      message: `Duplicate value for ${field}`,
    });
  }

  // Mongoose cast error (invalid ObjectId)
  if (err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      message: `Invalid ${(err as any).path}: ${(err as any).value}`,
    });
  }

  // Upload errors (multer)
  if (err.name === 'MulterError') {
    const code = (err as any).code;
    return res.status(400).json({
      success: false,
      message:
        code === 'LIMIT_FILE_SIZE'
          ? 'Screenshot must be 8 MB or smaller'
          : 'Invalid upload',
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

  // Unknown error — log it and return generic 500
  reportError({
    requestId: (_req as any).headers?.['x-request-id'],
    method: _req.method,
    url: _req.originalUrl,
    name: err.name,
    message: err.message,
    stack: err.stack,
  });
  return res.status(500).json({
    success: false,
    message: process.env.NODE_ENV === 'production'
      ? 'Internal server error'
      : err.message || 'Internal server error',
  });
};
