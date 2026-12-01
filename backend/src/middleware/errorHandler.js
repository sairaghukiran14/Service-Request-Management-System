import { AppError } from '../utils/errors.js';

export function notFoundHandler(req, res) {
  res.status(404).json({
    error: {
      code: 'ROUTE_NOT_FOUND',
      message: `Route ${req.method} ${req.originalUrl} not found`,
    },
  });
}

export function errorHandler(err, _req, res, _next) {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body',
      },
    });
    return;
  }

  if (err instanceof AppError) {
    const errorPayload = {
      code: err.code,
      message: err.message,
    };
    if (err.details) {
      errorPayload.details = err.details;
    }
    res.status(err.statusCode).json({ error: errorPayload });
    return;
  }

  // PostgreSQL constraint or input syntax errors
  if (err?.code === '23505') {
    res.status(409).json({
      error: {
        code: 'DUPLICATE_RECORD',
        message: 'A record with those details already exists',
      },
    });
    return;
  }

  if (err?.code === '23514' || err?.code === '23502' || err?.code === '22P02') {
    res.status(400).json({
      error: {
        code: 'DATABASE_CONSTRAINT_ERROR',
        message: 'Request violates database constraints',
      },
    });
    return;
  }

  console.error('[Unhandled Error]', err);
  res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred',
    },
  });
}
