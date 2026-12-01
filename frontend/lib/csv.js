const FORMULA_PREFIX_REGEX = /^[=+\-@\t\r]/;

export const CSV_HEADERS = [
  "Request ID",
  "Client Name",
  "Email",
  "Company Name",
  "Service Type",
  "Priority",
  "Status",
  "Due Date",
  "Description",
  "Created At",
  "Updated At",
];

/**
 * Escapes a single cell according to RFC 4180 and neutralizes spreadsheet formula prefixes.
 * @param {unknown} value
 * @returns {string}
 */
export function escapeCsvCell(value) {
  if (value === null || value === undefined) {
    return "";
  }

  let str = String(value);
  if (FORMULA_PREFIX_REGEX.test(str)) {
    str = `'${str}`;
  }

  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }

  return str;
}

/**
 * Converts an array of service request objects into a UTF-8 BOM CSV string.
 * @param {Array<Record<string, unknown>>} requests
 * @returns {string}
 */
export function buildRequestsCsv(requests) {
  const rows = [CSV_HEADERS.map(escapeCsvCell).join(",")];

  for (const item of requests) {
    const row = [
      item.id,
      item.client_name,
      item.email,
      item.company_name,
      item.service_type,
      item.priority,
      item.status,
      item.due_date,
      item.description,
      item.created_at,
      item.updated_at,
    ];
    rows.push(row.map(escapeCsvCell).join(","));
  }

  return `\uFEFF${rows.join("\r\n")}`;
}

/**
 * Fetches all pages of requests matching the active filters (up to max batch size 100 per call).
 * @param {(filters: Record<string, unknown>) => Promise<{ data: any[], meta: { total: number } }>} fetchPage
 * @param {Record<string, unknown>} filters
 * @returns {Promise<any[]>}
 */
export async function fetchAllMatchingRequests(fetchPage, filters = {}) {
  const pageSize = 100;
  let offset = 0;
  const collected = [];

  while (true) {
    const result = await fetchPage({
      search: filters.search || undefined,
      status: filters.status || undefined,
      priority: filters.priority || undefined,
      service_type: filters.service_type || undefined,
      limit: pageSize,
      offset,
    });

    const items = Array.isArray(result?.data) ? result.data : [];
    collected.push(...items);

    const total = Number(result?.meta?.total ?? collected.length);
    if (items.length === 0 || collected.length >= total || items.length < pageSize) {
      break;
    }
    offset += pageSize;
  }

  return collected;
}

/**
 * Triggers a browser download for the given requests as a CSV file.
 * @param {Array<Record<string, unknown>>} requests
 * @param {string} [filename]
 */
export function downloadRequestsCsv(
  requests,
  filename = `service-requests-${new Date().toISOString().slice(0, 10)}.csv`
) {
  const csvContent = buildRequestsCsv(requests);
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
