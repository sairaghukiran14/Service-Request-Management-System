/**
 * Reusable field validators shared by the request and user validators.
 *
 * Each validator takes the raw value plus an `errors` array. On success it returns
 * the cleaned value (trimmed, canonical casing). On failure it pushes
 * `{ field, message }` onto `errors` and returns null, so a caller can check every
 * field and report all problems in one 400 response instead of one at a time.
 */

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

/** True for `{...}` objects; false for null, arrays and primitives. */
export function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Requires a string whose trimmed length is within [min, max].
 * @returns {string | null} The trimmed string.
 */
export function validateStringField(value, field, { min, max }, errors) {
  if (typeof value !== 'string') {
    errors.push({ field, message: `${field} must be a string` });
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length < min || trimmed.length > max) {
    errors.push({
      field,
      message: `${field} must be between ${min} and ${max} characters`,
    });
    return null;
  }
  return trimmed;
}

/**
 * Requires a plausible email address (at most 254 characters).
 * @returns {string | null} The trimmed, lower-cased email.
 */
export function validateEmailField(value, errors, field = 'email') {
  if (typeof value !== 'string') {
    errors.push({ field, message: `${field} must be a string` });
    return null;
  }
  const trimmed = value.trim().toLowerCase();
  if (trimmed.length === 0 || trimmed.length > 254 || !EMAIL_REGEX.test(trimmed)) {
    errors.push({ field, message: `${field} must be a valid email address` });
    return null;
  }
  return trimmed;
}

/**
 * Requires one of `allowedValues`, compared case-insensitively.
 * @returns {string | null} The value in its canonical casing, e.g. "in progress" -> "In Progress".
 */
export function validateEnumField(value, field, allowedValues, errors) {
  const canonical =
    typeof value === 'string'
      ? allowedValues.find((allowed) => allowed.toLowerCase() === value.trim().toLowerCase())
      : undefined;

  if (!canonical) {
    errors.push({ field, message: `${field} must be one of: ${allowedValues.join(', ')}` });
    return null;
  }
  return canonical;
}

/**
 * Requires a real calendar date in YYYY-MM-DD format (rejects e.g. 2026-02-30).
 * @returns {string | null} The trimmed date string.
 */
export function validateDateField(value, field, errors) {
  if (typeof value !== 'string') {
    errors.push({ field, message: `${field} must be a date string (YYYY-MM-DD)` });
    return null;
  }
  const trimmed = value.trim();
  const match = DATE_REGEX.exec(trimmed);
  if (!match) {
    errors.push({ field, message: `${field} must be in YYYY-MM-DD format` });
    return null;
  }

  // Round-trip through a UTC date: an impossible date like Feb 30 rolls over to
  // March, so the parts no longer match the input.
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() + 1 !== month ||
    date.getUTCDate() !== day
  ) {
    errors.push({ field, message: `${field} must be a valid calendar date` });
    return null;
  }

  return trimmed;
}

/**
 * Parses an optional non-negative integer query parameter given as a string.
 * Leaves `errors` untouched and returns undefined when the parameter is absent.
 * @returns {number | undefined}
 */
export function validateIntegerParam(value, field, { min, max }, errors) {
  if (value === undefined || value === '') {
    return undefined;
  }
  const raw = String(value);
  const number = Number(raw);
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(number) || number < min || number > max) {
    const range = max === Number.MAX_SAFE_INTEGER ? `at least ${min}` : `between ${min} and ${max}`;
    errors.push({ field, message: `${field} must be an integer ${range}` });
    return undefined;
  }
  return number;
}
