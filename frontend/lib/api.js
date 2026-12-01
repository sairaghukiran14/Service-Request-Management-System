export const SERVICE_TYPES = [
  "Bookkeeping",
  "Payroll",
  "Tax Filing",
  "CFO Advisory",
  "Business Incorporation",
];

export const PRIORITIES = ["Low", "Medium", "High"];

export const STATUSES = ["Pending", "In Progress", "Completed"];

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "";

export class ApiError extends Error {
  constructor(message, status, code, details = []) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function apiFetch(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    cache: "no-store",
  });

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const err = payload?.error;
    throw new ApiError(
      err?.message || `Request failed with status ${response.status}`,
      response.status,
      err?.code || "API_ERROR",
      Array.isArray(err?.details) ? err.details : []
    );
  }

  return payload;
}

export async function getDashboardCounts(options = {}) {
  const res = await apiFetch("/api/dashboard", { signal: options.signal });
  return res.data;
}

export async function getRequests(filters = {}, options = {}) {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.priority) params.set("priority", filters.priority);
  if (filters.service_type) params.set("service_type", filters.service_type);
  if (filters.search) params.set("search", filters.search);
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
