"use client";

/**
 * /users: admin-only user management. Lists all accounts, creates new ones with a
 * role, and deletes accounts (admins cannot delete themselves).
 *
 * Roles:
 * - admin:  everything, including deleting requests and managing users
 * - staff:  view, create and update requests
 * - viewer: read-only
 */
import { useCallback, useEffect, useId, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { DeleteConfirmModal } from "@/components/DeleteConfirmModal";
import { RequireAuth } from "@/components/RequireAuth";
import { useToast } from "@/components/ToastProvider";
import { ApiError, PERMISSIONS, ROLES, createUser, deleteUser, getUsers } from "@/lib/api";

/** Short description of each role, shown in the role picker. */
const ROLE_DESCRIPTIONS = {
  admin: "Full access, including deleting requests and managing users",
  staff: "Can view, create and update requests",
  viewer: "Read-only access",
};

const EMPTY_FORM = { name: "", email: "", password: "", role: "staff" };

/** Form for adding a user. Calls `onCreated(user)` after a successful save. */
function CreateUserForm({ onCreated }) {
  const baseId = useId();
  const toast = useToast();
  const [values, setValues] = useState(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function handleChange(event) {
    const { name, value } = event.target;
    setValues((prev) => ({ ...prev, [name]: value }));
    setFieldErrors((prev) => ({ ...prev, [name]: "" }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitError("");
    setSubmitting(true);
    try {
      const created = await createUser(values);
      toast.success(`User ${created.email} created as ${created.role}.`);
      setValues(EMPTY_FORM);
      setFieldErrors({});
      onCreated(created);
    } catch (err) {
      // Show the server's per-field messages next to the matching inputs.
      if (err instanceof ApiError && err.details.length > 0) {
        setFieldErrors(
          Object.fromEntries(err.details.filter((d) => d.field).map((d) => [d.field, d.message]))
        );
      }
      const msg = err?.message || "Unable to create user.";
      setSubmitError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  }

  /** Renders a labelled input with its error message. */
  function renderInput(name, label, props) {
    const id = `${baseId}-${name}`;
    const error = fieldErrors[name];
    return (
      <div className="field">
        <label htmlFor={id} className="field-label">
          {label}
        </label>
        <input
          id={id}
          name={name}
          className={`control ${error ? "is-invalid" : ""}`}
          value={values[name]}
          onChange={handleChange}
          aria-invalid={error ? "true" : "false"}
          aria-describedby={error ? `${id}-err` : undefined}
          required
          {...props}
        />
        {error ? (
          <span id={`${id}-err`} className="error-msg">
            {error}
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <section className="card" aria-labelledby={`${baseId}-title`} style={{ marginBottom: "1rem" }}>
      <h2 id={`${baseId}-title`} className="card-title">
        Add User
      </h2>
      <form noValidate onSubmit={handleSubmit}>
        {submitError ? (
          <div className="alert alert-error" role="alert">
            {submitError}
          </div>
        ) : null}

        <div className="form-grid">
          {renderInput("name", "Full Name", { type: "text", autoComplete: "off" })}
          {renderInput("email", "Email Address", {
            type: "email",
            autoComplete: "off",
            autoCapitalize: "none",
            spellCheck: false,
          })}
          {renderInput("password", "Temporary Password", {
            type: "password",
            autoComplete: "new-password",
            minLength: 8,
          })}

          <div className="field">
            <label htmlFor={`${baseId}-role`} className="field-label">
              Role
            </label>
            <select
              id={`${baseId}-role`}
              name="role"
              className="control"
              value={values.role}
              onChange={handleChange}
              aria-describedby={`${baseId}-role-hint`}
            >
              {ROLES.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>
            <span id={`${baseId}-role-hint`} className="field-hint">
              {ROLE_DESCRIPTIONS[values.role]}
            </span>
          </div>
        </div>

        <div className="page-actions" style={{ marginBlockStart: "1rem" }}>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? "Creating..." : "Create User"}
          </button>
        </div>
      </form>
    </section>
  );
}

function UsersContent() {
  const toast = useToast();
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deletingUser, setDeletingUser] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const reloadUsers = useCallback(async () => {
    try {
      setUsers(await getUsers());
      setError("");
    } catch (err) {
      const msg = err?.message || "Failed to load users.";
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  // Initial load, cancelled if the user leaves the page first.
  useEffect(() => {
    const controller = new AbortController();
    getUsers({ signal: controller.signal })
      .then((data) => {
        setUsers(data);
        setLoading(false);
      })
      .catch((err) => {
        if (err?.name === "AbortError") return;
        const msg = err?.message || "Failed to load users.";
        setError(msg);
        toast.error(msg);
        setLoading(false);
      });
    return () => controller.abort();
  }, [toast]);

  async function handleConfirmDelete(target) {
    setIsDeleting(true);
    setDeleteError("");
    try {
      await deleteUser(target.id);
      setDeletingUser(null);
      toast.success(`User ${target.email} deleted.`);
      await reloadUsers();
    } catch (err) {
      const msg = err?.message || "Failed to delete user.";
      setDeleteError(msg);
      toast.error(msg);
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Users</h1>
          <p className="page-subtitle">Manage who can sign in and what each person can do.</p>
        </div>
      </div>

      <CreateUserForm onCreated={reloadUsers} />

      {error ? (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className="card" role="status">
          Loading users...
        </div>
      ) : (
        <div tabIndex={0} role="region" aria-label="User accounts" className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Email</th>
                <th scope="col">Role</th>
                <th scope="col">Created</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <th scope="row">{user.name}</th>
                  <td data-label="Email">{user.email}</td>
                  <td data-label="Role">
                    <span className="badge">{user.role}</span>
                  </td>
                  <td data-label="Created">{new Date(user.created_at).toLocaleDateString()}</td>
                  <td data-label="Actions">
                    {user.id === currentUser?.id ? (
                      <span className="cell-subtext">You</span>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => {
                          setDeleteError("");
                          setDeletingUser(user);
                        }}
                      >
                        Delete
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <DeleteConfirmModal
        requestItem={deletingUser}
        isDeleting={isDeleting}
        errorMessage={deleteError}
        title="Delete User"
        confirmLabel="Delete User"
        description={
          <p>
            Delete <strong>{deletingUser?.name}</strong> ({deletingUser?.email})? They will be
            signed out immediately and will no longer be able to sign in.
          </p>
        }
        onCancel={() => {
          setDeletingUser(null);
          setDeleteError("");
        }}
        onConfirm={handleConfirmDelete}
      />
    </>
  );
}

export default function UsersPage() {
  return (
    <RequireAuth permission={PERMISSIONS.MANAGE_USERS}>
      <UsersContent />
    </RequireAuth>
  );
}
