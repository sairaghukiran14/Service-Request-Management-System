/**
 * Coloured pill labels for a request's status and priority.
 * The colours are defined by the badge-* classes in globals.css.
 */

/** CSS class per status. */
const STATUS_VARIANTS = {
  Pending: "badge-pending",
  "In Progress": "badge-in-progress",
  Completed: "badge-completed",
};

/** CSS class per priority. */
const PRIORITY_VARIANTS = {
  Low: "badge-priority-low",
  Medium: "badge-priority-medium",
  High: "badge-priority-high",
};

/** Shared markup: a coloured dot followed by the label. Unknown values get the plain `badge` style. */
function Badge({ variant, label }) {
  return (
    <span className={`badge ${variant ?? ""}`}>
      <span className="badge-dot" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function StatusBadge({ status }) {
  return <Badge variant={STATUS_VARIANTS[status]} label={status} />;
}

export function PriorityBadge({ priority }) {
  return <Badge variant={PRIORITY_VARIANTS[priority]} label={priority} />;
}
