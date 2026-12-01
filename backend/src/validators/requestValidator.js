import { ValidationError } from '../utils/errors.js';

export const VALID_SERVICE_TYPES = [
  'Bookkeeping',
  'Payroll',
  'Tax Filing',
  'CFO Advisory',
  'Business Incorporation',
];
export const VALID_PRIORITIES = ['Low', 'Medium', 'High'];
export const VALID_STATUSES = ['Pending', 'In Progress', 'Completed'];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

const SERVICE_TYPE_MAP = new Map(
  VALID_SERVICE_TYPES.map((val) => [val.toLowerCase(), val])
);
const PRIORITY_MAP = new Map(
  VALID_PRIORITIES.map((val) => [val.toLowerCase(), val])
);
const STATUS_MAP = new Map(
  VALID_STATUSES.map((val) => [val.toLowerCase(), val])
);

const UPDATABLE_FIELDS = [
  'client_name',
  'email',
  'company_name',
  'service_type',
  'description',
  'priority',
  'status',
  'due_date',
];

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validateStringField(value, field, { min, max }, errors) {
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

function validateEmailField(value, errors) {
  if (typeof value !== 'string') {
    errors.push({ field: 'email', message: 'email must be a string' });
    return null;
  }
  const trimmed = value.trim().toLowerCase();
  if (trimmed.length === 0 || trimmed.length > 254 || !EMAIL_REGEX.test(trimmed)) {
    errors.push({ field: 'email', message: 'email must be a valid email address' });
    return null;
  }
  return trimmed;
}

function validateEnumMap(value, field, canonicalMap, allowedValues, errors) {
  if (typeof value !== 'string') {
    errors.push({
      field,
      message: `${field} must be one of: ${allowedValues.join(', ')}`,
    });
    return null;
  }
  const canonical = canonicalMap.get(value.trim().toLowerCase());
  if (!canonical) {
    errors.push({
      field,
      message: `${field} must be one of: ${allowedValues.join(', ')}`,
    });
    return null;
  }
  return canonical;
}

function validateDateField(value, field, errors) {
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

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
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
 * Validates and normalizes a SERVICE-XXXXXXXX request ID parameter.
 * @param {string} rawId
 * @returns {string}
 */
export function parseRequestId(rawId) {
  if (typeof rawId !== 'string') {
    throw new ValidationError('Invalid request ID', [
      { field: 'id', message: 'id must be in SERVICE-XXXXXXXX format (8 digits)' },
    ]);
  }
  const normalized = rawId.trim().toUpperCase();
  if (!/^SERVICE-\d{8}$/.test(normalized)) {
    throw new ValidationError('Invalid request ID', [
      { field: 'id', message: 'id must be in SERVICE-XXXXXXXX format (8 digits)' },
    ]);
  }
  return normalized;
}

/**
 * Validates the payload for POST /api/requests.
 * @param {unknown} body
 */
export function validateCreateRequest(body) {
  if (!isPlainObject(body)) {
    throw new ValidationError('Request body must be a JSON object');
  }

  const errors = [];
  const client_name = validateStringField(
    body.client_name,
    'client_name',
    { min: 2, max: 100 },
    errors
  );
  const email = validateEmailField(body.email, errors);
  const company_name = validateStringField(
    body.company_name,
    'company_name',
    { min: 2, max: 150 },
    errors
  );
  const service_type = validateEnumMap(
    body.service_type,
    'service_type',
    SERVICE_TYPE_MAP,
    VALID_SERVICE_TYPES,
    errors
  );
  const description = validateStringField(
    body.description,
    'description',
    { min: 5, max: 2000 },
    errors
  );
  const priority =
    body.priority === undefined
      ? 'Medium'
      : validateEnumMap(body.priority, 'priority', PRIORITY_MAP, VALID_PRIORITIES, errors);
  const status =
    body.status === undefined
      ? 'Pending'
      : validateEnumMap(body.status, 'status', STATUS_MAP, VALID_STATUSES, errors);
  const due_date = validateDateField(body.due_date, 'due_date', errors);

  if (errors.length > 0) {
    throw new ValidationError('Invalid request payload', errors);
  }

  return {
    client_name,
    email,
    company_name,
    service_type,
    description,
    priority,
    status,
    due_date,
  };
}

/**
 * Validates the payload for PUT /api/requests/:id.
 * Supports full or partial updates while validating every provided field.
 * @param {unknown} body
 */
export function validateUpdateRequest(body) {
  if (!isPlainObject(body)) {
    throw new ValidationError('Request body must be a JSON object');
  }

  const providedKeys = UPDATABLE_FIELDS.filter(
    (key) => Object.prototype.hasOwnProperty.call(body, key) && body[key] !== undefined
  );

  if (providedKeys.length === 0) {
    throw new ValidationError('At least one updatable field must be provided', [
      {
        message: `Provide at least one of: ${UPDATABLE_FIELDS.join(', ')}`,
      },
    ]);
  }

  const errors = [];
  const updates = {};

  if (providedKeys.includes('client_name')) {
    updates.client_name = validateStringField(
      body.client_name,
      'client_name',
      { min: 2, max: 100 },
      errors
    );
  }
  if (providedKeys.includes('email')) {
    updates.email = validateEmailField(body.email, errors);
  }
  if (providedKeys.includes('company_name')) {
    updates.company_name = validateStringField(
      body.company_name,
      'company_name',
      { min: 2, max: 150 },
      errors
    );
  }
  if (providedKeys.includes('service_type')) {
    updates.service_type = validateEnumMap(
      body.service_type,
      'service_type',
      SERVICE_TYPE_MAP,
      VALID_SERVICE_TYPES,
      errors
    );
  }
  if (providedKeys.includes('description')) {
    updates.description = validateStringField(
      body.description,
      'description',
      { min: 5, max: 2000 },
      errors
    );
  }
  if (providedKeys.includes('priority')) {
    updates.priority = validateEnumMap(
      body.priority,
      'priority',
      PRIORITY_MAP,
      VALID_PRIORITIES,
      errors
    );
  }
  if (providedKeys.includes('status')) {
    updates.status = validateEnumMap(
      body.status,
      'status',
      STATUS_MAP,
      VALID_STATUSES,
      errors
    );
  }
  if (providedKeys.includes('due_date')) {
    updates.due_date = validateDateField(body.due_date, 'due_date', errors);
  }

  if (errors.length > 0) {
    throw new ValidationError('Invalid update payload', errors);
  }

  return updates;
}

/**
 * Validates query parameters for GET /api/requests.
 * @param {Record<string, unknown>} query
 */
export function validateListQuery(query) {
  const errors = [];
  const filters = {
    limit: 50,
    offset: 0,
  };

  if (query.status !== undefined && query.status !== '') {
    filters.status = validateEnumMap(
      query.status,
      'status',
      STATUS_MAP,
      VALID_STATUSES,
      errors
    );
  }
  if (query.priority !== undefined && query.priority !== '') {
    filters.priority = validateEnumMap(
      query.priority,
      'priority',
      PRIORITY_MAP,
      VALID_PRIORITIES,
      errors
    );
  }
  if (query.service_type !== undefined && query.service_type !== '') {
    filters.service_type = validateEnumMap(
      query.service_type,
      'service_type',
      SERVICE_TYPE_MAP,
      VALID_SERVICE_TYPES,
      errors
    );
  }
  if (query.search !== undefined && query.search !== '') {
    filters.search = validateStringField(query.search, 'search', { min: 1, max: 100 }, errors);
  }

  if (query.limit !== undefined && query.limit !== '') {
    const rawLimit = String(query.limit);
    const limit = Number(rawLimit);
    if (!/^\d+$/.test(rawLimit) || !Number.isInteger(limit) || limit < 1 || limit > 100) {
      errors.push({ field: 'limit', message: 'limit must be an integer between 1 and 100' });
    } else {
      filters.limit = limit;
    }
  }

  if (query.offset !== undefined && query.offset !== '') {
    const rawOffset = String(query.offset);
    const offset = Number(rawOffset);
    if (!/^\d+$/.test(rawOffset) || !Number.isSafeInteger(offset) || offset < 0) {
      errors.push({ field: 'offset', message: 'offset must be a non-negative integer' });
    } else {
      filters.offset = offset;
    }
  }

  if (errors.length > 0) {
    throw new ValidationError('Invalid query parameters', errors);
  }

  return filters;
}
