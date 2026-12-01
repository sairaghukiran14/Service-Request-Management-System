/**
 * Grey shimmering placeholders shown while data loads. Each skeleton roughly
 * matches the shape of the real content so the page does not jump when it arrives.
 * They are announced to screen readers as a single "Loading..." status.
 */
import { REQUEST_TABLE_COLUMNS } from "@/lib/api";

/** One placeholder bar. `pill` gives fully rounded ends (for badges). */
function SkeletonBlock({ width = "100%", height = "1rem", pill = false }) {
  return (
    <span
      className={`skeleton ${pill ? "skeleton-pill" : ""}`}
      style={{ inlineSize: width, blockSize: height }}
      aria-hidden="true"
    />
  );
}

/** Placeholder for RequestTable with `rows` rows. */
export function RequestTableSkeleton({ rows = 5 }) {
  return (
    <div
      className="table-wrapper"
      role="status"
      aria-busy="true"
      aria-label="Loading service requests"
    >
      <span className="visually-hidden">Loading service requests...</span>
      <table className="data-table">
        <thead>
          <tr>
            {REQUEST_TABLE_COLUMNS.map((column) => (
              <th key={column} scope="col">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }, (_, idx) => (
            <tr key={idx}>
              <th scope="row">
                <SkeletonBlock width="2.5rem" height="1rem" />
              </th>
              <td data-label="Client Name">
                <div style={{ display: "grid", gap: "0.35rem" }}>
                  <SkeletonBlock width="8rem" height="0.95rem" />
                  <SkeletonBlock width="10.5rem" height="0.75rem" />
                </div>
              </td>
              <td data-label="Company Name">
                <SkeletonBlock width="7rem" height="0.95rem" />
              </td>
              <td data-label="Service Type">
                <SkeletonBlock width="6.5rem" height="0.95rem" />
              </td>
              <td data-label="Priority">
                <SkeletonBlock width="4.5rem" height="1.5rem" pill />
              </td>
              <td data-label="Status">
                <SkeletonBlock width="7rem" height="2.125rem" />
              </td>
              <td data-label="Due Date">
                <SkeletonBlock width="5.5rem" height="0.95rem" />
              </td>
              <td data-label="Actions">
                <div className="table-actions">
                  <SkeletonBlock width="3.5rem" height="2.125rem" />
                  <SkeletonBlock width="3.25rem" height="2.125rem" />
                  <SkeletonBlock width="4rem" height="2.125rem" />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Placeholder for the dashboard: KPI cards, two breakdown cards and a table. */
export function DashboardSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading dashboard data">
      <span className="visually-hidden">Loading dashboard metrics and recent requests...</span>

      <div className="kpi-grid">
        {Array.from({ length: 4 }, (_, idx) => (
          <div key={idx} className="kpi-card">
            <SkeletonBlock width="60%" height="0.8rem" />
            <div style={{ marginBlockStart: "0.625rem" }}>
              <SkeletonBlock width="3.5rem" height="2rem" />
            </div>
          </div>
        ))}
      </div>

      <div className="breakdown-grid">
        {/* 3 priority rows and 5 service type rows, like the real cards. */}
        {[3, 5].map((barCount, cardIdx) => (
          <div key={cardIdx} className="card">
            <SkeletonBlock width="8.5rem" height="1.125rem" />
            <ul className="breakdown-list" style={{ marginBlockStart: "1rem" }}>
              {Array.from({ length: barCount }, (_, rowIdx) => (
                <li key={rowIdx}>
                  <div className="breakdown-row">
                    <SkeletonBlock width="45%" height="0.9rem" />
                    <SkeletonBlock width="3.5rem" height="0.9rem" />
                  </div>
                  <div style={{ marginBlockStart: "0.4rem" }}>
                    <SkeletonBlock width="100%" height="0.45rem" pill />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <RequestTableSkeleton rows={5} />
    </div>
  );
}

/** Placeholder for the /requests/[id] detail page. */
export function RequestDetailSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading request details">
      <span className="visually-hidden">Loading request details...</span>

      <div className="page-header">
        <div style={{ display: "grid", gap: "0.5rem" }}>
          <SkeletonBlock width="7rem" height="0.9rem" />
          <SkeletonBlock width="16rem" height="2rem" />
          <SkeletonBlock width="10rem" height="1rem" />
        </div>
        <div className="page-actions">
          <SkeletonBlock width="7.5rem" height="2.75rem" />
          <SkeletonBlock width="5rem" height="2.75rem" />
        </div>
      </div>

      <div className="card">
        <div className="detail-grid">
          {Array.from({ length: 8 }, (_, idx) => (
            <div key={idx} style={{ display: "grid", gap: "0.4rem" }}>
              <SkeletonBlock width="5.5rem" height="0.75rem" />
              <SkeletonBlock width="75%" height="1.1rem" />
            </div>
          ))}
        </div>

        <div style={{ marginBlockStart: "1.5rem", display: "grid", gap: "0.5rem" }}>
          <SkeletonBlock width="5.5rem" height="0.75rem" />
          <SkeletonBlock width="100%" height="1rem" />
          <SkeletonBlock width="85%" height="1rem" />
        </div>
      </div>
    </div>
  );
}
