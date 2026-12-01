/**
 * Error classes the API throws on purpose. The central error handler
 * (middleware/errorHandler.js) turns any AppError into a JSON response of the form
 * `{ error: { code, message, details? } }` using its statusCode.
 */

/** Base class for expected errors that map to a specific HTTP status. */
export class AppError extends Error {
  /**
   * @param {string} message Human-readable message, returned to the client.
   * @param {number} statusCode HTTP status code.
   * @param {string} code Stable machine-readable code the frontend can branch on.
   * @param {Array<{ field?: string, message: string }>} [details] Per-field problems.
   */
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR', details = undefined) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
    if (details !== undefined) {
      this.details = details;
    }
  }
}

/** 400: the request body, query or URL parameter is invalid. */
export class ValidationError extends AppError {
  /**
   * @param {string} message
   * @param {Array<{ field?: string, message: string }>} [details]
   */
  constructor(message = 'Validation failed', details = []) {
    super(message, 400, 'VALIDATION_ERROR', details);
  }
}

/** 401: no valid login (missing, invalid or expired token, or wrong credentials). */
export class UnauthorizedError extends AppError {
  /**
   * @param {string} message
   * @param {string} [code]
   */
  constructor(message = 'Authentication required', code = 'UNAUTHORIZED') {
    super(message, 401, code);
  }
}

/** 403: logged in, but the user's role does not allow this action. */
export class ForbiddenError extends AppError {
  /**
   * @param {string} message
   */
  constructor(message = 'You do not have permission to perform this action') {
    super(message, 403, 'FORBIDDEN');
  }
}

/** 404: the requested record does not exist. */
export class NotFoundError extends AppError {
  /**
   * @param {string} message
   */
  constructor(message = 'Resource not found') {
    super(message, 404, 'NOT_FOUND');
  }
}

/** 409: the request conflicts with existing data (e.g. duplicate email). */
export class ConflictError extends AppError {
  /**
   * @param {string} message
   */
  constructor(message = 'Resource already exists') {
    super(message, 409, 'CONFLICT');
  }
}
