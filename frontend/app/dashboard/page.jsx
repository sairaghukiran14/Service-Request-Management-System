"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { DeleteConfirmModal } from "@/components/DeleteConfirmModal";
import { RequestFormModal } from "@/components/RequestFormModal";
import { RequestTable } from "@/components/RequestTable";
import { DashboardSkeleton } from "@/components/Skeletons";
import { useToast } from "@/components/ToastProvider";
import {
  PRIORITIES,
  SERVICE_TYPES,
  deleteRequest,
  getDashboardCounts,
  updateRequest,
} from "@/lib/api";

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

export default function DashboardPage() {
  const toast = useToast();
  const [dashboard, setDashboard] = useState(EMPTY_DASHBOARD);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editingRequest, setEditingRequest] = useState(null);
  const [deletingRequest, setDeletingRequest] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [updatingId, setUpdatingId] = useState(null);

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
                {[...PRIORITIES].reverse().map((priority) => {
                  const count = dashboard.byPriority?.[priority] || 0;
                  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
                  return (
                    <li key={priority}>
                      <div className="breakdown-row">
                        <span>{priority}</span>
                        <strong>
                          {count} ({pct}%)
                        </strong>
                      </div>
                      <div className="breakdown-bar-track" aria-hidden="true">
                        <div
                          className="breakdown-bar-fill"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="card">
              <h2 className="card-title">By Service Type</h2>
              <ul className="breakdown-list">
                {SERVICE_TYPES.map((service) => {
                  const count = dashboard.byServiceType?.[service] || 0;
                  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
                  return (
                    <li key={service}>
                      <div className="breakdown-row">
                        <span>{service}</span>
                        <strong>
                          {count} ({pct}%)
                        </strong>
                      </div>
                      <div className="breakdown-bar-track" aria-hidden="true">
                        <div
                          className="breakdown-bar-fill"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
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
