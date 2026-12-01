"use client";

/**
 * Create / edit form for a service request, shown in a native <dialog>.
 *
 * - Create mode when `initialData` is null; edit mode when it has an `id`.
 * - Fields are checked in the browser as the user leaves each one (on blur) and
 *   again on submit. The server validates too; its per-field errors are shown
 *   next to the matching inputs.
 * - The form body only mounts while the dialog is open, and is keyed by request id,
 *   so it always starts with fresh values.
 * - Cancel, Close and the Escape key all go through handleCancel, which shows an
 *   info toast saying nothing was saved. They are ignored while a save is running.
 */
import { useEffect, useId, useRef, useState } from "react";
import { useToast } from "@/components/ToastProvider";
import {
  ApiError,
  PRIORITIES,
  SERVICE_TYPES,
  STATUSES,
  createRequest,
  updateRequest,
} from "@/lib/api";

// Same rules as the backend (validators/common.js), for instant feedback.
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Form values for a new request, or a copy of the request being edited. */
function getInitialValues(initialData) {
  return {
    client_name: initialData?.client_name || "",
    email: initialData?.email || "",
    company_name: initialData?.company_name || "",
    service_type: initialData?.service_type || "",
    description: initialData?.description || "",
    priority: initialData?.priority || "Medium",
    status: initialData?.status || "Pending",
    due_date: initialData?.due_date || "",
  };
}

/**
 * Validates one field.
 * @returns {string} An error message, or "" if the value is valid.
 */
function validateField(name, value) {
  const trimmed = typeof value === "string" ? value.trim() : "";

  switch (name) {
    case "client_name":
      if (trimmed.length < 2 || trimmed.length > 100) {
        return "Client name must be between 2 and 100 characters.";
      }
      return "";
    case "email":
      if (!EMAIL_REGEX.test(trimmed)) {
        return "Enter an email address in the format you@company.com.";
      }
      return "";
    case "company_name":
      if (trimmed.length < 2 || trimmed.length > 150) {
        return "Company name must be between 2 and 150 characters.";
      }
      return "";
    case "service_type":
      if (!SERVICE_TYPES.includes(trimmed)) {
        return "Please select a service type.";
      }
      return "";
    case "description":
      if (trimmed.length < 5 || trimmed.length > 2000) {
        return "Description must be between 5 and 2000 characters.";
      }
      return "";
    case "due_date": {
      const match = DATE_REGEX.exec(trimmed);
      if (!match) {
        return "Select a valid due date (YYYY-MM-DD).";
      }
      // Reject impossible dates like Feb 30 (they roll over into the next month).
      const year = Number(match[1]);
      const month = Number(match[2]);
      const day = Number(match[3]);
      const date = new Date(Date.UTC(year, month - 1, day));
      if (
        date.getUTCFullYear() !== year ||
        date.getUTCMonth() + 1 !== month ||
        date.getUTCDate() !== day
      ) {
        return "Select a valid calendar date.";
      }
      return "";
    }
    default:
      return "";
  }
}

/** The form itself; rendered inside the dialog only while it is open. */
function RequestFormBody({ initialData, onClose, onCancel, onSubmittingChange, onSaved, titleId }) {
  const formRef = useRef(null);
  const baseId = useId();
  const isEdit = Boolean(initialData?.id);

  const [values, setValues] = useState(() => getInitialValues(initialData));
  const [fieldErrors, setFieldErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [submitError, setSubmitError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  /** Updates a value; re-validates only fields the user has already left once. */
  function handleChange(event) {
    const { name, value } = event.target;
    setValues((prev) => ({ ...prev, [name]: value }));
    setSubmitError("");

    if (touched[name] || fieldErrors[name]) {
      const err = validateField(name, value);
      setFieldErrors((prev) => ({ ...prev, [name]: err }));
    }
  }

  /** Validates a field when focus leaves it. */
  function handleBlur(event) {
    const { name, value } = event.target;
    setTouched((prev) => ({ ...prev, [name]: true }));
    const err = validateField(name, value);
    setFieldErrors((prev) => ({ ...prev, [name]: err }));
  }

  /** Validates everything, focuses the first invalid field, or saves. */
  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitError("");

    const fieldsToCheck = [
      "client_name",
      "email",
      "company_name",
      "service_type",
      "due_date",
      "description",
    ];
    const nextErrors = {};
    const nextTouched = {};

    for (const field of fieldsToCheck) {
      nextTouched[field] = true;
      const err = validateField(field, values[field]);
      if (err) {
        nextErrors[field] = err;
      }
    }

    setTouched((prev) => ({ ...prev, ...nextTouched }));
    setFieldErrors(nextErrors);

    const firstInvalidField = fieldsToCheck.find((f) => nextErrors[f]);
    if (firstInvalidField) {
      const el = formRef.current?.elements.namedItem(firstInvalidField);
      if (el && typeof el.focus === "function") {
        el.focus();
      }
      return;
    }

    setIsSubmitting(true);
    onSubmittingChange(true);
    try {
      const payload = {
        client_name: values.client_name.trim(),
        email: values.email.trim(),
        company_name: values.company_name.trim(),
        service_type: values.service_type,
        description: values.description.trim(),
        priority: values.priority,
        status: values.status,
        due_date: values.due_date,
      };

      const saved = isEdit
        ? await updateRequest(initialData.id, payload)
        : await createRequest(payload);

      onSaved(saved, isEdit ? "updated" : "created");
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.details.length > 0) {
        const apiFieldErrors = {};
        for (const item of err.details) {
          if (item.field) {
            apiFieldErrors[item.field] = item.message;
          }
        }
        setFieldErrors((prev) => ({ ...prev, ...apiFieldErrors }));
        setSubmitError(err.message);
      } else {
        setSubmitError(err?.message || "Unable to save request. Please try again.");
      }
    } finally {
      setIsSubmitting(false);
      onSubmittingChange(false);
    }
  }

  /** Unique element id for a field, so labels and error messages link up. */
  function idFor(name) {
    return `${baseId}-${name}`;
  }

  return (
    <>
      <div className="dialog-header">
        <h1 id={titleId} className="dialog-title">
          {isEdit ? `Edit ${initialData.id}` : "New Service Request"}
        </h1>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={onCancel}
          disabled={isSubmitting}
          aria-label="Close dialog"
        >
          Close
        </button>
      </div>

      <form ref={formRef} noValidate onSubmit={handleSubmit}>
        <div className="dialog-body">
          {submitError ? (
            <div className="alert alert-error" role="alert">
              {submitError}
            </div>
          ) : null}

          <div className="form-grid">
            <div className="field">
              <label htmlFor={idFor("client_name")} className="field-label">
                Client Name <span className="required-mark" aria-hidden="true">*</span>
              </label>
              <input
                id={idFor("client_name")}
                name="client_name"
                type="text"
                className={`control ${fieldErrors.client_name ? "is-invalid" : ""}`}
                value={values.client_name}
                onChange={handleChange}
                onBlur={handleBlur}
                required
                minLength={2}
                maxLength={100}
                autoComplete="name"
                autoFocus
                aria-invalid={fieldErrors.client_name ? "true" : "false"}
                aria-describedby={fieldErrors.client_name ? idFor("client_name-err") : undefined}
              />
              {fieldErrors.client_name ? (
                <span id={idFor("client_name-err")} className="error-msg">
                  {fieldErrors.client_name}
                </span>
              ) : null}
            </div>

            <div className="field">
              <label htmlFor={idFor("email")} className="field-label">
                Email Address <span className="required-mark" aria-hidden="true">*</span>
              </label>
              <span id={idFor("email-hint")} className="field-hint">
                Format: you@company.com
              </span>
              <input
                id={idFor("email")}
                name="email"
                type="email"
                className={`control ${fieldErrors.email ? "is-invalid" : ""}`}
                value={values.email}
                onChange={handleChange}
                onBlur={handleBlur}
                required
                autoComplete="email"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                aria-invalid={fieldErrors.email ? "true" : "false"}
                aria-describedby={
                  fieldErrors.email
                    ? `${idFor("email-hint")} ${idFor("email-err")}`
                    : idFor("email-hint")
                }
              />
              {fieldErrors.email ? (
                <span id={idFor("email-err")} className="error-msg">
                  {fieldErrors.email}
                </span>
              ) : null}
            </div>

            <div className="field">
              <label htmlFor={idFor("company_name")} className="field-label">
                Company Name <span className="required-mark" aria-hidden="true">*</span>
              </label>
              <input
                id={idFor("company_name")}
                name="company_name"
                type="text"
                className={`control ${fieldErrors.company_name ? "is-invalid" : ""}`}
                value={values.company_name}
                onChange={handleChange}
                onBlur={handleBlur}
                required
                minLength={2}
                maxLength={150}
                autoComplete="organization"
                aria-invalid={fieldErrors.company_name ? "true" : "false"}
                aria-describedby={fieldErrors.company_name ? idFor("company_name-err") : undefined}
              />
              {fieldErrors.company_name ? (
                <span id={idFor("company_name-err")} className="error-msg">
                  {fieldErrors.company_name}
                </span>
              ) : null}
            </div>

            <div className="field">
              <label htmlFor={idFor("service_type")} className="field-label">
                Service Type <span className="required-mark" aria-hidden="true">*</span>
              </label>
              <select
                id={idFor("service_type")}
                name="service_type"
                className={`control ${fieldErrors.service_type ? "is-invalid" : ""}`}
                value={values.service_type}
                onChange={handleChange}
                onBlur={handleBlur}
                required
                aria-invalid={fieldErrors.service_type ? "true" : "false"}
                aria-describedby={fieldErrors.service_type ? idFor("service_type-err") : undefined}
              >
                <option value="">Select a service...</option>
                {SERVICE_TYPES.map((service) => (
                  <option key={service} value={service}>
                    {service}
                  </option>
                ))}
              </select>
              {fieldErrors.service_type ? (
                <span id={idFor("service_type-err")} className="error-msg">
                  {fieldErrors.service_type}
                </span>
              ) : null}
            </div>

            <div className="field">
              <label htmlFor={idFor("due_date")} className="field-label">
                Due Date <span className="required-mark" aria-hidden="true">*</span>
              </label>
              <input
                id={idFor("due_date")}
                name="due_date"
                type="date"
                className={`control ${fieldErrors.due_date ? "is-invalid" : ""}`}
                value={values.due_date}
                onChange={handleChange}
                onBlur={handleBlur}
                required
                aria-invalid={fieldErrors.due_date ? "true" : "false"}
                aria-describedby={fieldErrors.due_date ? idFor("due_date-err") : undefined}
              />
              {fieldErrors.due_date ? (
                <span id={idFor("due_date-err")} className="error-msg">
                  {fieldErrors.due_date}
                </span>
              ) : null}
            </div>

            <fieldset className="fieldset-group">
              <legend className="fieldset-legend">Priority</legend>
              <div className="radio-row">
                {PRIORITIES.map((priority) => (
                  <label key={priority} className="radio-option">
                    <input
                      type="radio"
                      name="priority"
                      value={priority}
                      checked={values.priority === priority}
                      onChange={handleChange}
                    />
                    <span>{priority}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="fieldset-group field-full">
              <legend className="fieldset-legend">Status</legend>
              <div className="radio-row">
                {STATUSES.map((status) => (
                  <label key={status} className="radio-option">
                    <input
                      type="radio"
                      name="status"
                      value={status}
                      checked={values.status === status}
                      onChange={handleChange}
                    />
                    <span>{status}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="field field-full">
              <label htmlFor={idFor("description")} className="field-label">
                Description <span className="required-mark" aria-hidden="true">*</span>
              </label>
              <span id={idFor("description-hint")} className="field-hint">
                Minimum 5 characters. Describe the scope or deliverables.
              </span>
              <textarea
                id={idFor("description")}
                name="description"
                className={`control ${fieldErrors.description ? "is-invalid" : ""}`}
                value={values.description}
                onChange={handleChange}
                onBlur={handleBlur}
                required
                minLength={5}
                maxLength={2000}
                aria-invalid={fieldErrors.description ? "true" : "false"}
                aria-describedby={
                  fieldErrors.description
                    ? `${idFor("description-hint")} ${idFor("description-err")}`
                    : idFor("description-hint")
                }
              />
              {fieldErrors.description ? (
                <span id={idFor("description-err")} className="error-msg">
                  {fieldErrors.description}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="dialog-footer">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onCancel}
            disabled={isSubmitting}
          >
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
            {isSubmitting
              ? "Saving..."
              : isEdit
                ? "Save Changes"
                : "Create Request"}
          </button>
        </div>
      </form>
    </>
  );
}

/**
 * @param {{
 *   isOpen: boolean,
 *   onClose: () => void,
 *   onSaved: (saved: object, action: "created" | "updated") => void,
 *   initialData?: object | null,   The request to edit, or null to create one.
 * }} props
 */
export function RequestFormModal({ isOpen, onClose, onSaved, initialData = null }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const toast = useToast();
  const [submitting, setSubmitting] = useState(false);
  const isEdit = Boolean(initialData?.id);

  /** Closes without saving and confirms that with an info toast. */
  function handleCancel() {
    if (submitting) return;
    toast.info(
      isEdit
        ? `Edit cancelled. No changes were saved to ${initialData.id}.`
        : "New request discarded. Nothing was saved."
    );
    onClose();
  }

  // Open/close the native dialog to match the `isOpen` prop.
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
      className="rms-dialog"
      aria-labelledby={titleId}
      onCancel={(e) => {
        // Escape key: close through React state instead of letting the browser do it.
        e.preventDefault();
        handleCancel();
      }}
    >
      {isOpen ? (
        <RequestFormBody
          key={initialData?.id ?? "new"}
          initialData={initialData}
          onClose={onClose}
          onCancel={handleCancel}
          onSubmittingChange={setSubmitting}
          onSaved={onSaved}
          titleId={titleId}
        />
      ) : null}
    </dialog>
  );
}
