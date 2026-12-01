"use client";

/**
 * Confirmation dialog shown before deleting something. Uses the native <dialog>
 * element, so focus trapping and the Escape key come from the browser.
 *
 * It is open whenever `requestItem` is set. By default the text describes a
 * service request; pass `title`, `description` and `confirmLabel` to reuse it for
 * other records (the Users page does this).
 *
 * While `isDeleting` is true, both buttons and Escape are disabled so the dialog
 * cannot be closed halfway through the delete. Cancelling (button or Escape)
 * shows an info toast confirming nothing was deleted.
 */
import { useEffect, useId, useRef } from "react";
import { useToast } from "@/components/ToastProvider";

/**
 * @param {{
 *   requestItem: object | null,     The record to delete; null keeps the dialog closed.
 *   isDeleting: boolean,
 *   errorMessage?: string,
 *   onCancel: () => void,
 *   onConfirm: (item: object) => void,
 *   title?: string,
 *   description?: React.ReactNode,
 *   confirmLabel?: string,
 * }} props
 */
export function DeleteConfirmModal({
  requestItem,
  isDeleting,
  errorMessage,
  onCancel,
  onConfirm,
  title = "Delete Request",
  description,
  confirmLabel = "Delete Request",
}) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const isOpen = Boolean(requestItem);
  const toast = useToast();

  function handleCancel() {
    if (isDeleting) return;
    toast.info("Delete cancelled. Nothing was deleted.");
    onCancel();
  }

  // Open/close the native dialog to match the `requestItem` prop.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  return (
    <dialog
      ref={dialogRef}
      className="rms-dialog rms-dialog-sm"
      aria-labelledby={titleId}
      onCancel={(e) => {
        // Escape key: let React state decide whether the dialog closes.
        e.preventDefault();
        handleCancel();
      }}
    >
      <div className="dialog-header">
        <h1 id={titleId} className="dialog-title">
          {title}
        </h1>
      </div>

      <div className="dialog-body">
        {errorMessage ? (
          <div className="alert alert-error" role="alert">
            {errorMessage}
          </div>
        ) : null}
        {description ?? (
          <p>
            Are you sure you want to delete request{" "}
            <strong>{requestItem?.id}</strong> for{" "}
            <strong>{requestItem?.client_name}</strong> ({requestItem?.company_name})?
            This action cannot be undone.
          </p>
        )}
      </div>

      <div className="dialog-footer">
        <button
          type="button"
          className="btn btn-secondary"
          autoFocus
          onClick={handleCancel}
          disabled={isDeleting}
        >
          Cancel
        </button>
        <button
          type="button"
          className="btn btn-danger"
          onClick={() => onConfirm(requestItem)}
          disabled={isDeleting}
        >
          {isDeleting ? "Deleting..." : confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
