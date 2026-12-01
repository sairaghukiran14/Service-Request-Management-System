"use client";

/**
 * /dashboard: overview of all service requests.
 *
 * Shows KPI cards (total, pending, in progress, completed), breakdowns by priority
 * and service type, and the 5 most recent requests. Everything comes from a
 * single GET /api/dashboard call, reloaded after any change made on this page.
 * Create/edit/delete controls appear only for roles allowed to use them.
 */
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { DeleteConfirmModal } from "@/components/DeleteConfirmModal";
import { RequestFormModal } from "@/components/RequestFormModal";
import { RequestTable } from "@/components/RequestTable";
import { RequireAuth } from "@/components/RequireAuth";
import { DashboardSkeleton } from "@/components/Skeletons";
import { useToast } from "@/components/ToastProvider";
import {
  PERMISSIONS,
  PRIORITIES,
  SERVICE_TYPES,
  deleteRequest,
  getDashboardCounts,
  updateRequest,
} from "@/lib/api";

/** Initial state before the first load, so the page can render without null checks. */
const EMPTY_DASHBOARD = {
  totalRequests: 0,
  byStatus: { Pending: 0, "In Progress": 0, Completed: 0 },
  byPriority: { Low: 0, Medium: 0, High: 0 },
  byServiceType: {
    Bookkeeping: 0,
    Payroll: 0,
    "Tax Filing": 0,
    "CFO Advisory": 0,
    "Business Incorporation": 0,
  },
  recentRequests: [],
};

/** One breakdown card row: label, count, percentage of the total, and a bar. */
function BreakdownRow({ label, count, total }) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
  return (
    <li>
      <div className="breakdown-row">
        <span>{label}</span>
        <strong>
          {count} ({pct}%)
        </strong>
      </div>
      <div className="breakdown-bar-track" aria-hidden="true">
        <div className="breakdown-bar-fill" style={{ width: `${pct}%` }} />
      </div>
    </li>
  );
}

function DashboardContent() {
  const toast = useToast();
  const { can } = useAuth();
  const canCreate = can(PERMISSIONS.CREATE_REQUESTS);
  const canUpdate = can(PERMISSIONS.UPDATE_REQUESTS);
  const canDelete = can(PERMISSIONS.DELETE_REQUESTS);
  const [dashboard, setDashboard] = useState(EMPTY_DASHBOARD);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editingRequest, setEditingRequest] = useState(null);
  const [deletingRequest, setDeletingRequest] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [updatingId, setUpdatingId] = useState(null);

  /** Re-fetches the dashboard; `withSkeleton` shows the loading placeholder (Refresh button). */
  const reloadDashboard = useCallback(
    async (withSkeleton = false) => {
      if (withSkeleton) setLoading(true);
      setError("");
      try {
        const data = await getDashboardCounts();
        setDashboard(data);
      } catch (err) {
        const msg = err?.message || "Failed to load dashboard data.";
        setError(msg);
        toast.error(msg);
      } finally {
        setLoading(false);
      }
    },
    [toast]
  );

  // Initial load. The request is cancelled if the user leaves the page first.
  useEffect(() => {
    const controller = new AbortController();

    getDashboardCounts({ signal: controller.signal })
      .then((data) => {
        setDashboard(data);
        setError("");
        setLoading(false);
      })
      .catch((err) => {
        if (err?.name === "AbortError") return;
        const msg = err?.message || "Failed to load dashboard data.";
        setError(msg);
        toast.error(msg);
        setLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [toast]);

  async function handleQuickStatusChange(id, nextStatus) {
    setUpdatingId(id);
    setError("");
    try {
      await updateRequest(id, { status: nextStatus });
      toast.success(`Request ${id} status updated to ${nextStatus}.`);
      await reloadDashboard();
    } catch (err) {
      const msg = err?.message || "Failed to update request status.";
      setError(msg);
      toast.error(msg);
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleConfirmDelete(item) {
    if (!item) return;
    setIsDeleting(true);
    setDeleteError("");
    try {
      await deleteRequest(item.id);
      setDeletingRequest(null);
      toast.success(`Request ${item.id} deleted.`);
      await reloadDashboard();
    } catch (err) {
      const msg = err?.message || "Failed to delete request.";
      setDeleteError(msg);
      toast.error(msg);
    } finally {
      setIsDeleting(false);
    }
  }

  function handleSaved(saved, action) {
    toast.success(`Request ${saved.id} (${saved.client_name}) ${action} successfully.`);
    reloadDashboard();
  }

  const total = dashboard.totalRequests || 0;

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Dashboard</h1>
          <p className="page-subtitle">
            Live overview of client service requests, priorities, and workloads.
          </p>
        </div>
        <div className="page-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => reloadDashboard(true)}
            disabled={loading}
          >
            Refresh
          </button>
          <Link href="/requests" className="btn btn-secondary">
            View All Requests
          </Link>
          {canCreate ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setEditingRequest(null);
                setFormOpen(true);
              }}
            >
              + New Request
            </button>
          ) : null}
        </div>
      </div>

      {error ? (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      ) : null}

      {loading ? (
        <DashboardSkeleton />
      ) : (
        <>
          <section aria-label="Request summary metrics" className="kpi-grid">
            <div className="kpi-card">
              <div className="kpi-label">Total Requests</div>
              <div className="kpi-value">{total}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Pending</div>
              <div className="kpi-value">{dashboard.byStatus.Pending}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">In Progress</div>
              <div className="kpi-value">{dashboard.byStatus["In Progress"]}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Completed</div>
              <div className="kpi-value">{dashboard.byStatus.Completed}</div>
            </div>
          </section>

          <section aria-label="Request breakdowns" className="breakdown-grid">
            <div className="card">
              <h2 className="card-title">By Priority</h2>
              <ul className="breakdown-list">
                {/* Highest priority first. */}
                {[...PRIORITIES].reverse().map((priority) => (
                  <BreakdownRow
                    key={priority}
                    label={priority}
                    count={dashboard.byPriority?.[priority] || 0}
                    total={total}
                  />
                ))}
              </ul>
            </div>

            <div className="card">
              <h2 className="card-title">By Service Type</h2>
              <ul className="breakdown-list">
                {SERVICE_TYPES.map((service) => (
                  <BreakdownRow
                    key={service}
                    label={service}
                    count={dashboard.byServiceType?.[service] || 0}
                    total={total}
                  />
                ))}
              </ul>
            </div>
          </section>

          <section aria-label="Recent requests">
            <div className="page-header" style={{ marginBlockEnd: "0.75rem" }}>
              <h2 className="card-title" style={{ marginBlockEnd: 0 }}>
                Recent Requests
              </h2>
              <Link href="/requests" className="btn btn-secondary btn-sm">
                Manage All
              </Link>
            </div>

            <RequestTable
              requests={dashboard.recentRequests || []}
              caption="Five most recent client service requests"
              updatingId={updatingId}
              canUpdate={canUpdate}
              canDelete={canDelete}
              onQuickStatusChange={handleQuickStatusChange}
              onEdit={(item) => {
                setEditingRequest(item);
                setFormOpen(true);
              }}
              onDelete={(item) => {
                setDeleteError("");
                setDeletingRequest(item);
              }}
            />
          </section>
        </>
      )}

      <RequestFormModal
        isOpen={formOpen}
        initialData={editingRequest}
        onClose={() => {
          setFormOpen(false);
          setEditingRequest(null);
        }}
        onSaved={handleSaved}
      />

      <DeleteConfirmModal
        requestItem={deletingRequest}
        isDeleting={isDeleting}
        errorMessage={deleteError}
        onCancel={() => {
          setDeletingRequest(null);
          setDeleteError("");
        }}
        onConfirm={handleConfirmDelete}
      />
    </>
  );
}

export default function DashboardPage() {
  return (
    <RequireAuth permission={PERMISSIONS.READ_REQUESTS} fallback={<DashboardSkeleton />}>
      <DashboardContent />
    </RequireAuth>
  );
}
