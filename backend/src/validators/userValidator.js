/**
 * Validation for the /api/auth and /api/users endpoints.
 */
import { ROLES } from '../auth/permissions.js';
import { ValidationError } from '../utils/errors.js';
import {
  isPlainObject,
  validateEmailField,
  validateEnumField,
  validateStringField,
} from './common.js';

/** Password length limits. 128 is a cap that guards against very slow hashing. */
const PASSWORD_MIN = 8;
const PASSWORD_MAX = 128;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Validates the body for POST /api/auth/login. The password is checked only for
 * presence: applying the length rules here would tell an attacker which passwords
 * cannot be valid.
 * @param {unknown} body
 * @returns {{ email: string, password: string }}
 */
export function validateLogin(body) {
  if (!isPlainObject(body)) {
    throw new ValidationError('Request body must be a JSON object');
  }

  const errors = [];
  const email = validateEmailField(body.email, errors);
  if (typeof body.password !== 'string' || body.password.length === 0) {
    errors.push({ field: 'password', message: 'password is required' });
  }

  if (errors.length > 0) {
    throw new ValidationError('Invalid login payload', errors);
  }
  return { email, password: body.password };
}

/**
 * Validates the body for POST /api/users (admin only).
 * @param {unknown} body
 * @returns {{ name: string, email: string, password: string, role: string }}
 */
export function validateCreateUser(body) {
  if (!isPlainObject(body)) {
    throw new ValidationError('Request body must be a JSON object');
  }

  const errors = [];
  const name = validateStringField(body.name, 'name', { min: 2, max: 100 }, errors);
  const email = validateEmailField(body.email, errors);
  const role = validateEnumField(body.role, 'role', ROLES, errors);

  // Passwords are not trimmed: leading/trailing spaces are part of the password.
  const { password } = body;
  if (
    typeof password !== 'string' ||
    password.length < PASSWORD_MIN ||
    password.length > PASSWORD_MAX
  ) {
    errors.push({
      field: 'password',
      message: `password must be between ${PASSWORD_MIN} and ${PASSWORD_MAX} characters`,
    });
  }

  if (errors.length > 0) {
    throw new ValidationError('Invalid user payload', errors);
  }
  return { name, email, password, role };
}

/**
 * Validates a user ID (UUID) from the URL.
 * @param {string} rawId
 * @returns {string}
 */
export function parseUserId(rawId) {
  const id = typeof rawId === 'string' ? rawId.trim().toLowerCase() : '';
  if (!UUID_REGEX.test(id)) {
    throw new ValidationError('Invalid user ID', [
      { field: 'id', message: 'id must be a UUID' },
    ]);
  }
  return id;
}
