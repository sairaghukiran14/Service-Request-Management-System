"use client";

import Link from "next/link";
import { useId } from "react";
import { PriorityBadge } from "@/components/Badges";
import { STATUSES } from "@/lib/api";

export function RequestTable({
  requests,
  caption,
  updatingId,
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
            <th scope="col">Request ID</th>
            <th scope="col">Client Name</th>
            <th scope="col">Company Name</th>
            <th scope="col">Service Type</th>
            <th scope="col">Priority</th>
            <th scope="col">Status</th>
            <th scope="col">Due Date</th>
            <th scope="col">Actions</th>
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
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => onEdit(item)}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => onDelete(item)}
                  >
                    Delete
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
