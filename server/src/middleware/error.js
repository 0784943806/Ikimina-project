import { ZodError } from 'zod';
import { ApiError } from '../utils/ApiError.js';
import { config } from '../config/env.js';

export function notFoundHandler(req, res, next) {
  next(ApiError.notFound(`Route ${req.method} ${req.originalUrl} not found.`, 'ROUTE_NOT_FOUND'));
}

export function errorHandler(error, req, res, next) { // eslint-disable-line no-unused-vars
  let status = error.statusCode || 500;
  let message = error.message || 'Internal server error.';
  let code = error.code || 'INTERNAL_ERROR';
  let details = error.details;

  if (error instanceof ZodError) {
    status = 400;
    code = 'VALIDATION_ERROR';
    message = 'Please correct the highlighted fields.';
    details = error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message }));
  } else if (error.name === 'ValidationError') {
    status = 400;
    code = 'VALIDATION_ERROR';
    message = Object.values(error.errors).map((e) => e.message).join(' ');
  } else if (error.name === 'CastError') {
    status = 400;
    code = 'INVALID_IDENTIFIER';
    message = 'A supplied identifier is invalid.';
  } else if (error.code === 11000) {
    status = 409;
    code = 'DUPLICATE_RESOURCE';
    message = 'This operation conflicts with an existing record.';
    details = error.keyValue;
  }

  if (status >= 500) {
    console.error('[error]', error);
    if (config.nodeEnv === 'production') message = 'An unexpected server error occurred. Please try again.';
  }

  res.status(status).json({
    success: false,
    error: { message, code, ...(details ? { details } : {}) }
  });
}
