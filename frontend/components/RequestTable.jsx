"use client";

/**
 * Table of service requests, used on the dashboard (recent requests) and the
 * requests page (full list).
 *
 * - Below 760px wide, CSS turns each row into a stacked card (see globals.css).
 * - Users who can update requests get a status dropdown and an Edit button; others
 *   see a read-only status badge. Only users who can delete see Delete.
 * - If `onSortChange` is given, the Due Date header becomes a sort button that
 *   cycles: soonest first -> latest first -> default order (newest created first).
 */
import Link from "next/link";
import { useId } from "react";
import { PriorityBadge, StatusBadge } from "@/components/Badges";
import { REQUEST_TABLE_COLUMNS, STATUSES } from "@/lib/api";

/**
 * Next sort state when the Due Date header is clicked.
 * @param {{ sort_by?: string, order?: string }} sort
 */
function nextDueDateSort(sort) {
  if (sort?.sort_by !== "due_date") return { sort_by: "due_date", order: "asc" };
  if (sort.order === "asc") return { sort_by: "due_date", order: "desc" };
  return { sort_by: "", order: "" };
}

/** Header for the Due Date column: plain text, or a sort button. */
function DueDateHeader({ sort, onSortChange }) {
  if (!onSortChange) {
    return <th scope="col">Due Date</th>;
  }

  const active = sort?.sort_by === "due_date";
  const ariaSort = active ? (sort.order === "desc" ? "descending" : "ascending") : "none";
  const arrow = active ? (sort.order === "desc" ? "↓" : "↑") : "↕";

  return (
    <th scope="col" aria-sort={ariaSort}>
      <button
        type="button"
        className="sort-button"
        onClick={() => onSortChange(nextDueDateSort(sort))}
      >
        Due Date
        <span className="sort-icon" aria-hidden="true">
          {arrow}
        </span>
      </button>
    </th>
  );
}

/**
 * @param {{
 *   requests: object[],
 *   caption: string,                    Screen-reader description of the table.
 *   updatingId?: string | null,         Disables that row's status dropdown while saving.
 *   canUpdate?: boolean,                Show status dropdown and Edit button.
 *   canDelete?: boolean,                Show Delete button.
 *   sort?: { sort_by?: string, order?: string },
 *   onSortChange?: (sort: { sort_by: string, order: string }) => void,
 *   onQuickStatusChange: (id: string, status: string) => void,
 *   onEdit: (item: object) => void,
 *   onDelete: (item: object) => void,
 * }} props
 */
export function RequestTable({
  requests,
  caption,
  updatingId,
  canUpdate = false,
  canDelete = false,
  sort,
  onSortChange,
  onQuickStatusChange,
  onEdit,
  onDelete,
}) {
  const captionId = useId();

  if (requests.length === 0) {
    return (
      <div className="card empty-state">
        <p>No requests match your current view.</p>
      </div>
    );
  }

  return (
    // Focusable region so keyboard users can scroll a table wider than the screen.
    <div
      tabIndex={0}
      role="region"
      aria-labelledby={captionId}
      className="table-wrapper"
    >
      <table className="data-table">
        <caption id={captionId} className="visually-hidden">
          {caption}
        </caption>
        <thead>
          <tr>
            {REQUEST_TABLE_COLUMNS.map((column) =>
              column === "Due Date" ? (
                <DueDateHeader key={column} sort={sort} onSortChange={onSortChange} />
              ) : (
                <th key={column} scope="col">
                  {column}
                </th>
              )
            )}
          </tr>
        </thead>
        <tbody>
          {requests.map((item) => (
            <tr key={item.id}>
              <th scope="row">
                <Link
                  href={`/requests/${item.id}`}
                  className="nav-link"
                  style={{
                    paddingInline: 0,
                    minBlockSize: "auto",
                    fontFamily: "var(--font-geist-mono), monospace",
                  }}
                >
                  {item.id}
                </Link>
              </th>
              <td data-label="Client Name">
                <div>
                  <Link
                    href={`/requests/${item.id}`}
                    style={{ fontWeight: 600 }}
                  >
                    {item.client_name}
                  </Link>
                  <span className="cell-subtext">{item.email}</span>
                </div>
              </td>
              <td data-label="Company Name">{item.company_name}</td>
              <td data-label="Service Type">{item.service_type}</td>
              <td data-label="Priority">
                <PriorityBadge priority={item.priority} />
              </td>
              <td data-label="Status">
                {canUpdate ? (
                  <>
                    <label className="visually-hidden" htmlFor={`status-${item.id}`}>
                      Status for {item.client_name}
                    </label>
                    <select
                      id={`status-${item.id}`}
                      className="status-select"
                      value={item.status}
                      disabled={updatingId === item.id}
                      onChange={(e) => onQuickStatusChange(item.id, e.target.value)}
                    >
                      {STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>
                  </>
                ) : (
                  <StatusBadge status={item.status} />
                )}
              </td>
              <td data-label="Due Date">{item.due_date}</td>
              <td data-label="Actions">
                <div className="table-actions">
                  <Link
                    href={`/requests/${item.id}`}
                    className="btn btn-secondary btn-sm"
                  >
                    View
                  </Link>
                  {canUpdate ? (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => onEdit(item)}
                    >
                      Edit
                    </button>
                  ) : null}
                  {canDelete ? (
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => onDelete(item)}
                    >
                      Delete
                    </button>
                  ) : null}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
