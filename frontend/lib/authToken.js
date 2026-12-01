/**
 * Stores the login token (JWT) in localStorage and notifies subscribers when it
 * changes, including changes made in other browser tabs (via the `storage` event).
 *
 * React reads it through useSyncExternalStore in AuthProvider, and lib/api.js
 * reads it to add the Authorization header to every API call.
 *
 * Note: localStorage is readable by any script on the page, so this relies on the
 * app not having XSS holes. An httpOnly cookie would be the stricter alternative.
 */

const STORAGE_KEY = "rms.authToken";
const listeners = new Set();

function notify() {
  for (const listener of listeners) listener();
}

/**
 * @returns {string | null} The stored token, or null if logged out, on the server,
 *   or when storage is blocked (e.g. some private-browsing modes).
 */
export function getToken() {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Saves a token after a successful login. */
export function setToken(token) {
  try {
    window.localStorage.setItem(STORAGE_KEY, token);
  } catch {
    // Storage blocked: the session will last only until the page reloads.
  }
  notify();
}

/** Removes the token (logout, or the API said the token is no longer valid). */
export function clearToken() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing stored, nothing to remove.
  }
  notify();
}

/**
 * Subscribes to token changes in this tab and in other tabs.
 * @param {() => void} listener
 * @returns {() => void} Unsubscribe function.
 */
export function subscribeToken(listener) {
  listeners.add(listener);
  const onStorage = (event) => {
    if (event.key === STORAGE_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}
