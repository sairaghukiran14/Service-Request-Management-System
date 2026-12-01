/**
 * Validation for the /api/requests endpoints: request bodies, the :id URL
 * parameter, and list query parameters (filters, search, sorting, pagination).
 *
 * Validators either return clean, normalized data or throw a ValidationError (400)
 * that lists every invalid field at once.
 */
import { ValidationError } from '../utils/errors.js';
import {
  isPlainObject,
  validateDateField,
  validateEmailField,
  validateEnumField,
  validateIntegerParam,
  validateStringField,
} from './common.js';

export const VALID_SERVICE_TYPES = [
  'Bookkeeping',
  'Payroll',
  'Tax Filing',
  'CFO Advisory',
  'Business Incorporation',
];
export const VALID_PRIORITIES = ['Low', 'Medium', 'High'];
export const VALID_STATUSES = ['Pending', 'In Progress', 'Completed'];

/** Columns the list endpoint can sort by (`sort_by` query parameter). */
export const VALID_SORT_FIELDS = ['created_at', 'due_date'];
/** Sort directions (`order` query parameter). */
export const VALID_SORT_ORDERS = ['asc', 'desc'];

/** Largest page size a client may request. */
const MAX_PAGE_SIZE = 100;

/**
 * One validator per writable field. Create and update share these so the rules
 * for a field live in exactly one place. Order matters: it is the order errors
 * are reported in.
 */
const FIELD_VALIDATORS = {
  client_name: (value, errors) =>
    validateStringField(value, 'client_name', { min: 2, max: 100 }, errors),
  email: (value, errors) => validateEmailField(value, errors),
  company_name: (value, errors) =>
    validateStringField(value, 'company_name', { min: 2, max: 150 }, errors),
  service_type: (value, errors) =>
    validateEnumField(value, 'service_type', VALID_SERVICE_TYPES, errors),
  description: (value, errors) =>
    validateStringField(value, 'description', { min: 5, max: 2000 }, errors),
  priority: (value, errors) => validateEnumField(value, 'priority', VALID_PRIORITIES, errors),
  status: (value, errors) => validateEnumField(value, 'status', VALID_STATUSES, errors),
  due_date: (value, errors) => validateDateField(value, 'due_date', errors),
};

/** Field names that may be written by create/update. */
const UPDATABLE_FIELDS = Object.keys(FIELD_VALIDATORS);

/** Values used on create when the client omits these optional fields. */
const CREATE_DEFAULTS = { priority: 'Medium', status: 'Pending' };

/**
 * Validates and normalizes a SERVICE-XXXXXXXX request ID from the URL.
 * Accepts lower case and surrounding spaces ("service-00000001" -> "SERVICE-00000001").
 * @param {string} rawId
 * @returns {string}
 */
export function parseRequestId(rawId) {
  const normalized = typeof rawId === 'string' ? rawId.trim().toUpperCase() : '';
  if (!/^SERVICE-\d{8}$/.test(normalized)) {
    throw new ValidationError('Invalid request ID', [
      { field: 'id', message: 'id must be in SERVICE-XXXXXXXX format (8 digits)' },
    ]);
  }
  return normalized;
}

/**
 * Validates the body for POST /api/requests. Every field is required except
 * priority and status, which fall back to CREATE_DEFAULTS.
 * @param {unknown} body
 */
export function validateCreateRequest(body) {
  if (!isPlainObject(body)) {
    throw new ValidationError('Request body must be a JSON object');
  }

  const errors = [];
  const payload = {};
  for (const [field, validate] of Object.entries(FIELD_VALIDATORS)) {
    payload[field] =
      body[field] === undefined && field in CREATE_DEFAULTS
        ? CREATE_DEFAULTS[field]
        : validate(body[field], errors);
  }

  if (errors.length > 0) {
    throw new ValidationError('Invalid request payload', errors);
  }
  return payload;
}

/**
 * Validates the body for PUT /api/requests/:id. Supports partial updates: only the
 * fields present in the body are validated and returned. Unknown fields are ignored.
 * @param {unknown} body
 */
export function validateUpdateRequest(body) {
  if (!isPlainObject(body)) {
    throw new ValidationError('Request body must be a JSON object');
  }

  const providedFields = UPDATABLE_FIELDS.filter(
    (field) => Object.hasOwn(body, field) && body[field] !== undefined
  );
  if (providedFields.length === 0) {
    throw new ValidationError('At least one updatable field must be provided', [
      { message: `Provide at least one of: ${UPDATABLE_FIELDS.join(', ')}` },
    ]);
  }

  const errors = [];
  const updates = {};
  for (const field of providedFields) {
    updates[field] = FIELD_VALIDATORS[field](body[field], errors);
  }

  if (errors.length > 0) {
    throw new ValidationError('Invalid update payload', errors);
  }
  return updates;
}

/**
 * Validates query parameters for GET /api/requests. Empty strings are treated as
 * "not provided", which matches what HTML forms send for an "All" option.
 *
 * Supported parameters: status, priority, service_type, search, sort_by
 * (created_at | due_date), order (asc | desc), limit (1-100), offset (>= 0).
 *
 * @param {Record<string, unknown>} query
 * @returns {{ status?: string, priority?: string, service_type?: string, search?: string,
 *   sortBy: string, order: string, limit: number, offset: number }}
 */
export function validateListQuery(query) {
  const errors = [];
  const isSet = (key) => query[key] !== undefined && query[key] !== '';
  const filters = {};

  if (isSet('status')) {
    filters.status = validateEnumField(query.status, 'status', VALID_STATUSES, errors);
  }
  if (isSet('priority')) {
    filters.priority = validateEnumField(query.priority, 'priority', VALID_PRIORITIES, errors);
  }
  if (isSet('service_type')) {
    filters.service_type = validateEnumField(
      query.service_type,
      'service_type',
      VALID_SERVICE_TYPES,
      errors
    );
  }
  if (isSet('search')) {
    filters.search = validateStringField(query.search, 'search', { min: 1, max: 100 }, errors);
  }

  // Sorting: newest first unless the client asks otherwise. Sorting by due date
  // defaults to ascending (soonest due first), which is what users usually want.
  filters.sortBy = isSet('sort_by')
    ? validateEnumField(query.sort_by, 'sort_by', VALID_SORT_FIELDS, errors)
    : 'created_at';
  const defaultOrder = filters.sortBy === 'due_date' ? 'asc' : 'desc';
  filters.order = isSet('order')
    ? validateEnumField(query.order, 'order', VALID_SORT_ORDERS, errors)
    : defaultOrder;

  filters.limit =
    validateIntegerParam(query.limit, 'limit', { min: 1, max: MAX_PAGE_SIZE }, errors) ?? 50;
  filters.offset =
    validateIntegerParam(query.offset, 'offset', { min: 0, max: Number.MAX_SAFE_INTEGER }, errors) ??
    0;

  if (errors.length > 0) {
    throw new ValidationError('Invalid query parameters', errors);
  }
  return filters;
}
