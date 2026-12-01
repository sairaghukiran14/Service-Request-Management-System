export function StatusBadge({ status }) {
  const variant =
    status === "Completed"
      ? "badge-completed"
      : status === "In Progress"
        ? "badge-in-progress"
        : "badge-pending";

  return (
    <span className={`badge ${variant}`}>
      <span className="badge-dot" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}

export function PriorityBadge({ priority }) {
  const variant =
    priority === "High"
      ? "badge-priority-high"
      : priority === "Medium"
        ? "badge-priority-medium"
        : "badge-priority-low";

  return (
    <span className={`badge ${variant}`}>
      <span className="badge-dot" aria-hidden="true" />
      <span>{priority}</span>
    </span>
  );
}
