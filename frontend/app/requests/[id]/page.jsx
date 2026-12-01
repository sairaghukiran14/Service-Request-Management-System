"use client";

/**
 * /requests/[id]: details of one service request (dynamic route; `id` is the
 * SERVICE-XXXXXXXX request ID from the URL).
 *
 * Edit and Delete buttons appear only for roles allowed to use them. After a
 * delete, the user is sent back to the list.
 */
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { PriorityBadge, StatusBadge } from "@/components/Badges";
import { DeleteConfirmModal } from "@/components/DeleteConfirmModal";
import { RequestFormModal } from "@/components/RequestFormModal";
import { RequireAuth } from "@/components/RequireAuth";
import { RequestDetailSkeleton } from "@/components/Skeletons";
import { useToast } from "@/components/ToastProvider";
import { PERMISSIONS, deleteRequest, getRequestById } from "@/lib/api";

function RequestDetailContent() {
  const params = useParams();
  const router = useRouter();
  const toast = useToast();
  const { can } = useAuth();
  const canUpdate = can(PERMISSIONS.UPDATE_REQUESTS);
  const canDelete = can(PERMISSIONS.DELETE_REQUESTS);
  const requestId = params?.id;

  const [item, setItem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  // Load the request whenever the id in the URL changes.
  useEffect(() => {
    if (!requestId) return;
    const controller = new AbortController();

    getRequestById(requestId, { signal: controller.signal })
      .then((data) => {
        setItem(data);
        setError("");
        setLoading(false);
      })
      .catch((err) => {
        if (err?.name === "AbortError") return;
        const msg = err?.message || "Failed to load request details.";
        setError(msg);
        toast.error(msg);
        setLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [requestId, toast]);

  async function handleConfirmDelete() {
    if (!item) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await deleteRequest(item.id);
      setConfirmOpen(false);
      toast.success(`Request ${item.id} deleted.`);
      router.push("/requests");
    } catch (err) {
      const msg = err?.message || "Failed to delete request.";
      setDeleteError(msg);
      toast.error(msg);
      setDeleting(false);
    }
  }

  if (loading) {
    return <RequestDetailSkeleton />;
  }

  if (error && !item) {
    return (
      <div className="card">
        <div className="alert alert-error" role="alert">
          {error}
        </div>
        <Link href="/requests" className="btn btn-secondary">
          Back to Requests
        </Link>
      </div>
    );
  }

  return (
    <>
      <div className="page-header">
        <div>
          <Link href="/requests" className="page-subtitle">
            ← Back to Requests
          </Link>
          <h1 className="page-title" style={{ marginBlockStart: "0.35rem" }}>
            {item.id}: {item.client_name}
          </h1>
          <p className="page-subtitle">{item.company_name}</p>
        </div>

        <div className="page-actions">
          {canUpdate ? (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setFormOpen(true)}
            >
              Edit Request
            </button>
          ) : null}
          {canDelete ? (
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                setDeleteError("");
                setConfirmOpen(true);
              }}
            >
              Delete
            </button>
          ) : null}
        </div>
      </div>

      <section className="card" aria-label="Request details">
        <dl className="detail-grid">
          <div>
            <dt className="detail-term">Request ID</dt>
            <dd
              className="detail-value"
              style={{ fontFamily: "var(--font-geist-mono), monospace" }}
            >
              {item.id}
            </dd>
          </div>
          <div>
            <dt className="detail-term">Client Name</dt>
            <dd className="detail-value">{item.client_name}</dd>
          </div>
          <div>
            <dt className="detail-term">Email Address</dt>
            <dd className="detail-value">
              <a href={`mailto:${item.email}`} style={{ color: "var(--accent)" }}>
                {item.email}
              </a>
            </dd>
          </div>
          <div>
            <dt className="detail-term">Company Name</dt>
            <dd className="detail-value">{item.company_name}</dd>
          </div>
          <div>
            <dt className="detail-term">Service Type</dt>
            <dd className="detail-value">{item.service_type}</dd>
          </div>
          <div>
            <dt className="detail-term">Priority</dt>
            <dd className="detail-value">
              <PriorityBadge priority={item.priority} />
            </dd>
          </div>
          <div>
            <dt className="detail-term">Status</dt>
            <dd className="detail-value">
              <StatusBadge status={item.status} />
            </dd>
          </div>
          <div>
            <dt className="detail-term">Due Date</dt>
            <dd className="detail-value">{item.due_date}</dd>
          </div>
          <div>
            <dt className="detail-term">Last Updated</dt>
            <dd className="detail-value">
              {new Date(item.updated_at).toLocaleString()}
            </dd>
          </div>
        </dl>

        <div style={{ marginBlockStart: "1.5rem" }}>
          <div className="detail-term">Description</div>
          <p
            className="detail-value"
            style={{ whiteSpace: "pre-wrap", marginBlockStart: "0.4rem" }}
          >
            {item.description}
          </p>
        </div>
      </section>

      <RequestFormModal
        isOpen={formOpen}
        initialData={item}
        onClose={() => setFormOpen(false)}
        onSaved={(updated) => {
          setItem(updated);
          toast.success(`Request ${updated.id} updated successfully.`);
        }}
      />

      <DeleteConfirmModal
        requestItem={confirmOpen ? item : null}
        isDeleting={deleting}
        errorMessage={deleteError}
        onCancel={() => {
          setConfirmOpen(false);
          setDeleteError("");
        }}
        onConfirm={handleConfirmDelete}
      />
    </>
  );
}

/**
 * useParams() needs a Suspense boundary for dynamic routes when cacheComponents is
 * enabled (see next.config.mjs).
 */
export default function RequestDetailPage() {
  return (
    <Suspense fallback={<RequestDetailSkeleton />}>
      <RequireAuth permission={PERMISSIONS.READ_REQUESTS} fallback={<RequestDetailSkeleton />}>
        <RequestDetailContent />
      </RequireAuth>
    </Suspense>
  );
}
