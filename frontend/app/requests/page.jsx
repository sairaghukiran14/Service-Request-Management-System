"use client";

/**
 * /requests: the full list of service requests.
 *
 * Features: search, filters (service type, priority, status), sorting by due date,
 * server-side pagination (20 per page), CSV export of everything matching the
 * current filters, and create / edit / delete / quick status change.
 *
 * Which actions appear depends on the user's role (see RequireAuth and useAuth().can).
 *
 * Data flow: `filters` holds everything sent to GET /api/requests. Changing it
 * re-runs the loading effect, which cancels the previous request so a slow
 * response cannot overwrite a newer one.
 */
import { useCallback, useEffect, useId, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { DeleteConfirmModal } from "@/components/DeleteConfirmModal";
import { RequestFormModal } from "@/components/RequestFormModal";
import { RequestTable } from "@/components/RequestTable";
import { RequireAuth } from "@/components/RequireAuth";
import { RequestTableSkeleton } from "@/components/Skeletons";
import { useToast } from "@/components/ToastProvider";
import {
  PERMISSIONS,
  PRIORITIES,
  SERVICE_TYPES,
  SORT_OPTIONS,
  STATUSES,
  deleteRequest,
  getRequests,
  updateRequest,
} from "@/lib/api";
import { downloadRequestsCsv, fetchAllMatchingRequests } from "@/lib/csv";

const PAGE_SIZE = 20;

/** Filters with nothing selected. Empty strings mean "all" / default order. */
const DEFAULT_FILTERS = {
  search: "",
  status: "",
  priority: "",
  service_type: "",
  sort_by: "",
  order: "",
  offset: 0,
};

function RequestsContent() {
  const filterId = useId();
  const toast = useToast();
  const { can } = useAuth();
  const canCreate = can(PERMISSIONS.CREATE_REQUESTS);
  const canUpdate = can(PERMISSIONS.UPDATE_REQUESTS);
  const canDelete = can(PERMISSIONS.DELETE_REQUESTS);

  const [requests, setRequests] = useState([]);
  const [meta, setMeta] = useState({ total: 0, limit: PAGE_SIZE, offset: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // The search box is applied only on submit, so its text is kept separately.
  const [searchInput, setSearchInput] = useState("");
  const [filters, setFilters] = useState(DEFAULT_FILTERS);

  const [formOpen, setFormOpen] = useState(false);
  const [editingRequest, setEditingRequest] = useState(null);
  const [deletingRequest, setDeletingRequest] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [updatingId, setUpdatingId] = useState(null);
  const [exporting, setExporting] = useState(false);

  /**
   * Re-fetches the current page, e.g. after a create/update/delete.
   * `withSkeleton` swaps the table for the loading placeholder (used by Refresh).
   */
  const reloadRequests = useCallback(
    async (withSkeleton = false) => {
      if (withSkeleton) setLoading(true);
      setError("");
      try {
        const result = await getRequests({
          ...filters,
          limit: PAGE_SIZE,
        });
        setRequests(result.data);
        setMeta(result.meta);
      } catch (err) {
        const msg = err?.message || "Failed to load requests.";
        setError(msg);
        toast.error(msg);
      } finally {
        setLoading(false);
      }
    },
    [filters, toast]
  );

  // Load (or reload) whenever the filters, sort order or page change.
  useEffect(() => {
    const controller = new AbortController();

    getRequests(
      {
        ...filters,
        limit: PAGE_SIZE,
      },
      { signal: controller.signal }
    )
      .then((result) => {
        setRequests(result.data);
        setMeta(result.meta);
        setError("");
        setLoading(false);
      })
      .catch((err) => {
        if (err?.name === "AbortError") return;
        const msg = err?.message || "Failed to load requests.";
        setError(msg);
        toast.error(msg);
        setLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [filters, toast]);

  /**
   * Applies filter/sort changes and goes back to page 1. Sets `loading` here
   * because the effect above only runs after the next render.
   */
  function applyFilters(changes) {
    setLoading(true);
    setFilters((prev) => ({ ...prev, ...changes, offset: 0 }));
  }

  function handleSearchSubmit(event) {
    event.preventDefault();
    applyFilters({ search: searchInput.trim() });
  }

  /** The sort dropdown's value is "sort_by:order", e.g. "due_date:asc". */
  function handleSortSelect(value) {
    const [sort_by = "", order = ""] = value.split(":");
    applyFilters({ sort_by, order });
  }

  function handleResetFilters() {
    setSearchInput("");
    setLoading(true);
    setFilters(DEFAULT_FILTERS);
  }

  function goToOffset(offset) {
    setLoading(true);
    setFilters((prev) => ({ ...prev, offset }));
  }

  async function handleQuickStatusChange(id, nextStatus) {
    setUpdatingId(id);
    setError("");
    try {
      await updateRequest(id, { status: nextStatus });
      toast.success(`Request ${id} status updated to ${nextStatus}.`);
      await reloadRequests();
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
      await reloadRequests();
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
    reloadRequests();
  }

  /** Downloads every request matching the current filters (all pages) as CSV. */
  async function handleExportCsv() {
    setExporting(true);
    try {
      const allMatching = await fetchAllMatchingRequests(getRequests, filters);
      if (allMatching.length === 0) {
        toast.error("No service requests available to export.");
        return;
      }

      downloadRequestsCsv(allMatching);
      toast.success(
        `Exported ${allMatching.length} service request${allMatching.length === 1 ? "" : "s"} to CSV.`
      );
    } catch (err) {
      const msg = err?.message || "Failed to export service requests.";
      toast.error(msg);
    } finally {
      setExporting(false);
    }
  }

  const hasActiveFilters = Boolean(
    filters.search || filters.status || filters.priority || filters.service_type || filters.sort_by
  );
  const sortValue = filters.sort_by ? `${filters.sort_by}:${filters.order}` : "";
  const currentPage = Math.floor(meta.offset / PAGE_SIZE) + 1;
  const totalPages = Math.max(1, Math.ceil(meta.total / PAGE_SIZE));

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Service Requests</h1>
          <p className="page-subtitle">
            Create, filter, update, and track client service engagements.
          </p>
        </div>
        <div className="page-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => reloadRequests(true)}
            disabled={loading || exporting}
          >
            Refresh
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleExportCsv}
            disabled={loading || exporting}
          >
            {exporting ? "Exporting..." : "Export CSV"}
          </button>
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

      <section className="card" style={{ marginBottom: "1rem" }}>
        <search>
          <form className="filter-bar" onSubmit={handleSearchSubmit}>
            <div className="field">
              <label htmlFor={`${filterId}-search`} className="field-label">
                Search
              </label>
              <input
                id={`${filterId}-search`}
                type="search"
                className="control"
                placeholder="Request #, client, email, company, or description..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
              />
            </div>

            <div className="field">
              <label htmlFor={`${filterId}-service`} className="field-label">
                Service Type
              </label>
              <select
                id={`${filterId}-service`}
                className="control"
                value={filters.service_type}
                onChange={(e) => applyFilters({ service_type: e.target.value })}
              >
                <option value="">All Services</option>
                {SERVICE_TYPES.map((service) => (
                  <option key={service} value={service}>
                    {service}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor={`${filterId}-priority`} className="field-label">
                Priority
              </label>
              <select
                id={`${filterId}-priority`}
                className="control"
                value={filters.priority}
                onChange={(e) => applyFilters({ priority: e.target.value })}
              >
                <option value="">All Priorities</option>
                {PRIORITIES.map((priority) => (
                  <option key={priority} value={priority}>
                    {priority}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor={`${filterId}-status`} className="field-label">
                Status
              </label>
              <select
                id={`${filterId}-status`}
                className="control"
                value={filters.status}
                onChange={(e) => applyFilters({ status: e.target.value })}
              >
                <option value="">All Statuses</option>
                {STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </div>

            {/* Also available by clicking the Due Date column header; this dropdown
                is what phones use, since the table header is hidden there. */}
            <div className="field">
              <label htmlFor={`${filterId}-sort`} className="field-label">
                Sort By
              </label>
              <select
                id={`${filterId}-sort`}
                className="control"
                value={sortValue}
                onChange={(e) => handleSortSelect(e.target.value)}
              >
                {SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="page-actions">
              <button type="submit" className="btn btn-primary">
                Search
              </button>
              {hasActiveFilters ? (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleResetFilters}
                >
                  Clear
                </button>
              ) : null}
            </div>
          </form>
        </search>
      </section>

      {loading ? (
        <RequestTableSkeleton rows={6} />
      ) : (
        <>
          <RequestTable
            requests={requests}
            caption="All client service requests"
            updatingId={updatingId}
            canUpdate={canUpdate}
            canDelete={canDelete}
            sort={filters}
            onSortChange={applyFilters}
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

          <div
            className="page-header"
            style={{ marginBlockStart: "1rem", marginBlockEnd: 0 }}
          >
            <p className="page-subtitle">
              Showing {requests.length} of {meta.total} request
              {meta.total === 1 ? "" : "s"} (Page {currentPage} of {totalPages})
            </p>
            {meta.total > PAGE_SIZE ? (
              <div className="page-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={filters.offset === 0}
                  onClick={() => goToOffset(Math.max(0, filters.offset - PAGE_SIZE))}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={filters.offset + PAGE_SIZE >= meta.total}
                  onClick={() => goToOffset(filters.offset + PAGE_SIZE)}
                >
                  Next
                </button>
              </div>
            ) : null}
          </div>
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

export default function RequestsPage() {
  return (
    <RequireAuth
      permission={PERMISSIONS.READ_REQUESTS}
      fallback={<RequestTableSkeleton rows={6} />}
    >
      <RequestsContent />
    </RequireAuth>
  );
}
