"use client";

/**
 * Guards a page: renders its children only for a logged-in user who has the given
 * permission. Otherwise it shows a loading placeholder, redirects to /login, or
 * explains that access is denied.
 *
 * Children are not rendered (so their data requests do not run) until the session
 * is confirmed. This is a usability feature only; the API enforces the same
 * permissions on every request.
 *
 * Usage:
 *   <RequireAuth permission={PERMISSIONS.MANAGE_USERS} fallback={<Skeleton />}>
 *     <UsersContent />
 *   </RequireAuth>
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "@/components/AuthProvider";

/**
 * @param {{ permission?: string, fallback?: React.ReactNode, children: React.ReactNode }} props
 *   `fallback` is shown while the session is being checked.
 */
export function RequireAuth({ permission, fallback = null, children }) {
  const { status, can, error, retry } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status === "anonymous") {
      router.replace("/login");
    }
  }, [status, router]);

  if (status === "loading" || status === "anonymous") {
    return fallback;
  }

  if (status === "error") {
    return (
      <div className="card">
        <div className="alert alert-error" role="alert">
          {error}
        </div>
        <button type="button" className="btn btn-secondary" onClick={retry}>
          Try again
        </button>
      </div>
    );
  }

  if (permission && !can(permission)) {
    return (
      <div className="card">
        <div className="alert alert-error" role="alert">
          You do not have permission to view this page.
        </div>
        <Link href="/dashboard" className="btn btn-secondary">
          Go to Dashboard
        </Link>
      </div>
    );
  }

  return children;
}
