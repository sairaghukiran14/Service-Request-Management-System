"use client";

/**
 * Holds the login session for the whole app and exposes it through useAuth().
 *
 * The token lives in localStorage (lib/authToken.js). When a token is present,
 * the provider asks the API who it belongs to (GET /api/auth/me) so the user's
 * name, role and permissions are always current. Pages use `can(permission)` to
 * decide which buttons to show; the API enforces the same rules regardless.
 *
 * Session status values:
 * - "loading":       reading the token or checking it with the API
 * - "anonymous":     not logged in (RequireAuth redirects to /login)
 * - "authenticated": `user` is set
 * - "error":         the API could not be reached to check the token; `retry()` tries again
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { getCurrentUser, login as loginRequest } from "@/lib/api";
import { clearToken, getToken, setToken, subscribeToken } from "@/lib/authToken";
import { useToast } from "@/components/ToastProvider";

const AuthContext = createContext(null);

/** On the server there is no localStorage, so the token is "unknown" (undefined). */
const getServerToken = () => undefined;

export function AuthProvider({ children }) {
  const token = useSyncExternalStore(subscribeToken, getToken, getServerToken);
  const toast = useToast();

  // The user record for `session.token`. If it does not match the current token,
  // the user has not been loaded yet for that token.
  const [session, setSession] = useState({ token: null, user: null, error: "" });

  useEffect(() => {
    if (!token || session.token === token) return;

    const controller = new AbortController();
    getCurrentUser({ signal: controller.signal })
      .then((user) => setSession({ token, user, error: "" }))
      .catch((err) => {
        if (err?.name === "AbortError") return;
        // A 401 has already cleared the token in lib/api.js, which shows the login
        // page. Anything else (network down, server error) keeps the token so the
        // user can retry without logging in again.
        if (err?.status === 401) {
          toast.error("Your session has expired. Please sign in again.");
        } else {
          const message = err?.message || "Could not verify your session.";
          setSession({ token, user: null, error: message });
          toast.error(message);
        }
      });

    return () => controller.abort();
  }, [token, session.token, toast]);

  let status;
  if (token === undefined || (token && session.token !== token)) status = "loading";
  else if (!token) status = "anonymous";
  else if (session.error) status = "error";
  else status = "authenticated";

  const user = status === "authenticated" ? session.user : null;

  /** Logs in and stores the token. Throws ApiError on wrong credentials. */
  const login = useCallback(async (email, password) => {
    const result = await loginRequest(email, password);
    // Store the user first so the app does not need an extra /me call.
    setSession({ token: result.token, user: result.user, error: "" });
    setToken(result.token);
    return result.user;
  }, []);

  const logout = useCallback(() => {
    clearToken();
    setSession({ token: null, user: null, error: "" });
    toast.info("You have been signed out.");
  }, [toast]);

  /**
   * Clears a connection error. session.token no longer matches the token, so the
   * effect above runs again and re-checks it.
   */
  const retry = useCallback(() => {
    setSession({ token: null, user: null, error: "" });
  }, []);

  const value = useMemo(
    () => ({
      status,
      user,
      error: session.error,
      login,
      logout,
      retry,
      /** True if the logged-in user's role grants `permission`. */
      can: (permission) => Boolean(user?.permissions?.includes(permission)),
    }),
    [status, user, session.error, login, logout, retry]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** Returns the session; see the file comment for the fields. */
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
