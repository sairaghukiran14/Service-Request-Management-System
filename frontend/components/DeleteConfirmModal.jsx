"use client";

import { useEffect, useId, useRef } from "react";

export function DeleteConfirmModal({
  requestItem,
  isDeleting,
  errorMessage,
  onCancel,
  onConfirm,
}) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const isOpen = Boolean(requestItem);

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
        e.preventDefault();
        if (!isDeleting) onCancel();
      }}
    >
      <div className="dialog-header">
        <h1 id={titleId} className="dialog-title">
          Delete Request
        </h1>
      </div>

      <div className="dialog-body">
        {errorMessage ? (
          <div className="alert alert-error" role="alert">
            {errorMessage}
          </div>
        ) : null}
        <p>
          Are you sure you want to delete request{" "}
          <strong>{requestItem?.id}</strong> for{" "}
          <strong>{requestItem?.client_name}</strong> ({requestItem?.company_name})?
          This action cannot be undone.
        </p>
      </div>

      <div className="dialog-footer">
        <button
          type="button"
          className="btn btn-secondary"
          autoFocus
          onClick={onCancel}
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
          {isDeleting ? "Deleting..." : "Delete Request"}
        </button>
      </div>
    </dialog>
  );
}
