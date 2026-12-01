/**
 * Final middleware in the chain: turns errors into JSON responses.
 *
 * Every error response has the shape `{ error: { code, message, details? } }`.
 * Only unexpected errors (500) are logged, with the request method and URL, so
 * the server log shows which call failed.
 */
import { AppError } from '../utils/errors.js';

/** Postgres error codes: https://www.postgresql.org/docs/current/errcodes-appendix.html */
const PG_UNIQUE_VIOLATION = '23505';
const PG_CONSTRAINT_ERRORS = new Set([
  '23514', // check_violation, e.g. a status value outside the allowed list
  '23502', // not_null_violation
  '22P02', // invalid_text_representation, e.g. a malformed UUID
]);

/** 404 for any URL that no route matched. */
export function notFoundHandler(req, res) {
  res.status(404).json({
    error: {
      code: 'ROUTE_NOT_FOUND',
      message: `Route ${req.method} ${req.originalUrl} not found`,
    },
  });
}

/**
 * Express error handler. It must declare 4 parameters for Express to treat it as
 * an error handler, even though `next` is unused.
 */
export function errorHandler(err, req, res, _next) {
  // express.json() could not parse the body.
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body',
      },
    });
    return;
  }

  // Errors the app threw on purpose (validation, 401, 403, 404, 409).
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

  // A database constraint rejected the write. Validators catch most of these
  // earlier, so log the details to make the rare remaining cases debuggable.
  if (err?.code === PG_UNIQUE_VIOLATION) {
    console.warn(`[DB] ${req.method} ${req.originalUrl}: ${err.constraint ?? ''} ${err.detail ?? ''}`);
    res.status(409).json({
      error: {
        code: 'DUPLICATE_RECORD',
        message: 'A record with those details already exists',
      },
    });
    return;
  }

  if (PG_CONSTRAINT_ERRORS.has(err?.code)) {
    console.warn(`[DB] ${req.method} ${req.originalUrl}: ${err.code} ${err.message}`);
    res.status(400).json({
      error: {
        code: 'DATABASE_CONSTRAINT_ERROR',
        message: 'Request violates database constraints',
      },
    });
    return;
  }

  // Anything else is a bug or an outage: log it and hide internals from the client.
  console.error(`[Unhandled Error] ${req.method} ${req.originalUrl}`, err);
  res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred',
    },
  });
}
