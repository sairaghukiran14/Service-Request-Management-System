/**
 * CSV export of service requests: builds a spreadsheet-safe CSV string and
 * triggers a browser download. Pure functions (no React), so they are unit-tested
 * directly in tests/csv.test.js.
 */

/**
 * Cells starting with these characters could be run as formulas by Excel or
 * Google Sheets (CSV injection), so they are prefixed with an apostrophe.
 */
const FORMULA_PREFIX_REGEX = /^[=+\-@\t\r]/;

/** Column headers, in the same order as the values in buildRequestsCsv. */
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

  // The byte-order mark (BOM) makes Excel read the file as UTF-8, so accented
  // names display correctly. Rows end with CRLF as RFC 4180 specifies.
  return `\uFEFF${rows.join("\r\n")}`;
}

/**
 * Fetches all pages of requests matching the active filters and sort order
 * (100 per call, the API's maximum page size).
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
      sort_by: filters.sort_by || undefined,
      order: filters.order || undefined,
      limit: pageSize,
      offset,
    });

    const items = Array.isArray(result?.data) ? result.data : [];
    collected.push(...items);

    // Stop on an empty or short page, or once everything has been collected.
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
  // The link must be in the document for click() to start a download in Firefox.
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
