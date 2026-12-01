/**
 * Client for the RMS REST API, plus the option lists shared by forms and filters.
 *
 * Every call goes through apiFetch, which:
 * - adds the logged-in user's JWT as `Authorization: Bearer <token>`,
 * - parses the JSON body,
 * - throws an ApiError (with the server's code, message and field details) for any
 *   non-2xx response,
 * - clears the stored token on 401, which sends the user back to /login.
 */
import { clearToken, getToken } from "./authToken";

// These lists must match the backend (validators/requestValidator.js).
export const SERVICE_TYPES = [
  "Bookkeeping",
  "Payroll",
  "Tax Filing",
  "CFO Advisory",
  "Business Incorporation",
];

export const PRIORITIES = ["Low", "Medium", "High"];

export const STATUSES = ["Pending", "In Progress", "Completed"];

/** Request table column headers, shared by RequestTable and its loading skeleton. */
export const REQUEST_TABLE_COLUMNS = [
  "Request ID",
  "Client Name",
  "Company Name",
  "Service Type",
  "Priority",
  "Status",
  "Due Date",
  "Actions",
];

/** Sort choices for the requests list. The value is "sort_by:order"; "" = default. */
export const SORT_OPTIONS = [
  { value: "", label: "Newest first" },
  { value: "due_date:asc", label: "Due date: soonest first" },
  { value: "due_date:desc", label: "Due date: latest first" },
];

/** User roles, most to least privileged. Must match backend auth/permissions.js. */
export const ROLES = ["admin", "staff", "viewer"];

/** Permission names sent by the API in `user.permissions`. */
export const PERMISSIONS = Object.freeze({
  READ_REQUESTS: "requests:read",
  CREATE_REQUESTS: "requests:create",
  UPDATE_REQUESTS: "requests:update",
  DELETE_REQUESTS: "requests:delete",
  MANAGE_USERS: "users:manage",
});

/**
 * Empty (default) means requests go to this site's /api/*, which next.config.mjs
 * forwards to the backend. Set NEXT_PUBLIC_API_URL to call the backend directly.
 */
const API_BASE = process.env.NEXT_PUBLIC_API_URL || "";

/** Error thrown for any failed API call. */
export class ApiError extends Error {
  /**
   * @param {string} message Server-provided message, safe to show to the user.
   * @param {number} status HTTP status code (0 if the server was unreachable).
   * @param {string} code Server error code, e.g. VALIDATION_ERROR or FORBIDDEN.
   * @param {Array<{ field?: string, message: string }>} details Per-field errors.
   */
  constructor(message, status, code, details = []) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/**
 * User-facing message for an error response that has no JSON body from the API,
 * e.g. when the Next.js proxy cannot reach the backend (it answers with a bare 500).
 * @param {number} status
 */
function fallbackErrorMessage(status) {
  if (status >= 500) {
    return "The server is not responding right now. Please try again in a moment.";
  }
  return `Something went wrong (error ${status}). Please try again.`;
}

/**
 * Sends a request to the API and returns the parsed JSON body.
 * @param {string} path e.g. "/api/requests"
 * @param {RequestInit} [options]
 */
async function apiFetch(path, options = {}) {
  const token = getToken();
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {}),
      },
      cache: "no-store",
    });
  } catch (err) {
    // A cancelled request (AbortController) is not an error the user should see;
    // callers check for this name and ignore it.
    if (err?.name === "AbortError") throw err;
    // fetch only throws like this when the network or server is unreachable.
    throw new ApiError(
      "Cannot reach the server. Check your internet connection and try again.",
      0,
      "NETWORK_ERROR"
    );
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    // The token was rejected (expired, or the user was deleted): log out locally.
    if (response.status === 401 && token) {
      clearToken();
    }

    const err = payload?.error;
    throw new ApiError(
      err?.message || fallbackErrorMessage(response.status),
      response.status,
      err?.code || "API_ERROR",
      Array.isArray(err?.details) ? err.details : []
    );
  }

  return payload;
}

// ---------------------------------------------------------------------------
// Authentication
// ---------------------------------------------------------------------------

/**
 * Exchanges email + password for a token.
 * @returns {Promise<{ token: string, user: { id: string, name: string, email: string, role: string, permissions: string[] } }>}
 */
export async function login(email, password) {
  const res = await apiFetch("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  return res.data;
}

/** Returns the user that the stored token belongs to. */
export async function getCurrentUser(options = {}) {
  const res = await apiFetch("/api/auth/me", { signal: options.signal });
  return res.data;
}

// ---------------------------------------------------------------------------
// Service requests and dashboard
// ---------------------------------------------------------------------------

export async function getDashboardCounts(options = {}) {
  const res = await apiFetch("/api/dashboard", { signal: options.signal });
  return res.data;
}

/**
 * Lists requests. Empty filter values are left out of the query string.
 * @param {{ status?: string, priority?: string, service_type?: string, search?: string,
 *   sort_by?: string, order?: string, limit?: number, offset?: number }} filters
 * @returns {Promise<{ data: object[], meta: { total: number, limit: number, offset: number,
 *   sort_by: string, order: string } }>}
 */
export async function getRequests(filters = {}, options = {}) {
  const params = new URLSearchParams();
  for (const key of ["status", "priority", "service_type", "search", "sort_by", "order"]) {
    if (filters[key]) params.set(key, filters[key]);
  }
  if (filters.limit) params.set("limit", String(filters.limit));
  if (filters.offset !== undefined) params.set("offset", String(filters.offset));

  const query = params.toString();
  return apiFetch(`/api/requests${query ? `?${query}` : ""}`, {
    signal: options.signal,
  });
}

export async function getRequestById(id, options = {}) {
  const res = await apiFetch(`/api/requests/${encodeURIComponent(id)}`, {
    signal: options.signal,
  });
  return res.data;
}

export async function createRequest(data) {
  const res = await apiFetch("/api/requests", {
    method: "POST",
    body: JSON.stringify(data),
  });
  return res.data;
}

export async function updateRequest(id, data) {
  const res = await apiFetch(`/api/requests/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
  return res.data;
}

export async function deleteRequest(id) {
  return apiFetch(`/api/requests/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

// ---------------------------------------------------------------------------
// User management (admin only)
// ---------------------------------------------------------------------------

export async function getUsers(options = {}) {
  const res = await apiFetch("/api/users", { signal: options.signal });
  return res.data;
}

/** @param {{ name: string, email: string, password: string, role: string }} data */
export async function createUser(data) {
  const res = await apiFetch("/api/users", {
    method: "POST",
    body: JSON.stringify(data),
  });
  return res.data;
}

export async function deleteUser(id) {
  return apiFetch(`/api/users/${encodeURIComponent(id)}`, { method: "DELETE" });
}
