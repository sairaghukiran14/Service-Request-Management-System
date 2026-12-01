"use client";

/**
 * Toast notifications ("Request saved", "Failed to load", ...) for the whole app.
 *
 * Usage: `const toast = useToast(); toast.success("Saved"); toast.error("Oops");
 *         toast.info("Cancelled");` (info is for neutral events like a cancel or logout).
 *
 * Behaviour worth knowing when debugging:
 * - Toasts disappear after 5 seconds; hovering or focusing one pauses its timer.
 * - At most 5 are shown; older ones are dropped.
 * - While a modal <dialog> is open, new toasts are queued and only appear once the
 *   dialog closes, so they are not hidden behind the dialog. A toast "missing"
 *   while a dialog is open is therefore expected.
 * - Messages are also announced to screen readers.
 * - The toast container is a popover="manual" element, so it is drawn above
 *   everything else on the page.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";

const ToastContext = createContext(null);
const DEFAULT_DURATION_MS = 5000;

/**
 * Reads a message aloud to screen-reader users, using document.ariaNotify where
 * supported and an aria-live region otherwise.
 */
function announceToScreenReader(message, liveNode) {
  if (typeof document !== "undefined" && typeof document.ariaNotify === "function") {
    document.ariaNotify(message);
    return;
  }
  if (liveNode) {
    // Clear first, then set on the next frame, so repeating the same message is
    // still announced.
    liveNode.textContent = "";
    requestAnimationFrame(() => {
      liveNode.textContent = message;
    });
  }
}

/** Icon and screen-reader label for each toast type. */
const TOAST_ICONS = {
  success: { label: "Success", symbol: "✓" },
  error: { label: "Error", symbol: "!" },
  info: { label: "Notice", symbol: "i" },
};

/** One toast with its own auto-dismiss timer. */
function ToastItem({ toast, onDismiss, onRegisterButton }) {
  const pausedRef = useRef(false);
  const timerRef = useRef(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const startTimer = useCallback(() => {
    clearTimer();
    if (pausedRef.current || toast.duration <= 0) return;
    timerRef.current = setTimeout(() => {
      onDismiss(toast.id, false);
    }, toast.duration);
  }, [clearTimer, onDismiss, toast.duration, toast.id]);

  useEffect(() => {
    startTimer();
    return clearTimer;
  }, [startTimer, clearTimer]);

  const { label: iconLabel, symbol: iconSymbol } = TOAST_ICONS[toast.type] ?? TOAST_ICONS.success;

  return (
    <div
      className={`toast toast-${toast.type}`}
      onMouseEnter={() => {
        pausedRef.current = true;
        clearTimer();
      }}
      onMouseLeave={() => {
        pausedRef.current = false;
        startTimer();
      }}
      onFocus={() => {
        pausedRef.current = true;
        clearTimer();
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          pausedRef.current = false;
          startTimer();
        }
      }}
    >
      <span className="toast-icon" role="img" aria-label={iconLabel}>
        {iconSymbol}
      </span>
      <p className="toast-message">{toast.message}</p>
      <button
        ref={(el) => onRegisterButton(toast.id, el)}
        type="button"
        className="toast-close"
        aria-label={`Dismiss notification: ${toast.message}`}
        onClick={() => onDismiss(toast.id, true)}
      >
        Close
      </button>
    </div>
  );
}

export function ToastProvider({ children }) {
  // `toasts` are visible; `pendingQueueRef` holds toasts waiting for a dialog to close.
  const [toasts, setToasts] = useState([]);
  const regionRef = useRef(null);
  const liveRef = useRef(null);
  const buttonRefs = useRef(new Map());
  const pendingQueueRef = useRef([]);
  const lastTriggerRef = useRef(null);
  const nextIdRef = useRef(1);
  const liveLabelId = useId();

  // Close buttons by toast id, so focus can move to a neighbouring toast after one is dismissed.
  const registerButton = useCallback((id, el) => {
    if (el) {
      buttonRefs.current.set(id, el);
    } else {
      buttonRefs.current.delete(id);
    }
  }, []);

  /** Shows (or queues) a toast. Returns its id. */
  const showToast = useCallback((message, options = {}) => {
    const entry = {
      id: nextIdRef.current++,
      message,
      type: options.type || "success",
      duration: options.duration ?? DEFAULT_DURATION_MS,
    };

    if (typeof document !== "undefined") {
      lastTriggerRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;

      // Avoid surfacing background toasts while a modal dialog is open
      if (document.querySelector("dialog[open]")) {
        pendingQueueRef.current.push(entry);
        return entry.id;
      }
    }

    setToasts((prev) => [...prev.slice(-4), entry]);
    announceToScreenReader(message, liveRef.current);
    return entry.id;
  }, []);

  // Flush queued toasts once any open modal dialog closes
  useEffect(() => {
    if (typeof MutationObserver === "undefined") return;

    const observer = new MutationObserver(() => {
      if (pendingQueueRef.current.length === 0) return;
      if (document.querySelector("dialog[open]")) return;

      const queued = pendingQueueRef.current.splice(0);
      setToasts((prev) => [...prev, ...queued].slice(-5));
      const latest = queued[queued.length - 1];
      if (latest) {
        announceToScreenReader(latest.message, liveRef.current);
      }
    });

    observer.observe(document.body, {
      subtree: true,
      attributes: true,
      attributeFilter: ["open"],
    });

    return () => observer.disconnect();
  }, []);

  // Sync top-layer popover="manual" visibility with active toast count
  useEffect(() => {
    const region = regionRef.current;
    if (!region || typeof region.showPopover !== "function") return;

    try {
      if (toasts.length > 0 && !region.matches(":popover-open")) {
        region.showPopover();
      } else if (toasts.length === 0 && region.matches(":popover-open")) {
        region.hidePopover();
      }
    } catch {
      // Ignore if popover API state changes during teardown
    }
  }, [toasts.length]);

  /**
   * Removes a toast. If the user closed it, move keyboard focus to a neighbouring
   * toast, or back to where focus was before, so it is not lost.
   */
  const dismissToast = useCallback((id, userTriggered = false) => {
    setToasts((prev) => {
      const idx = prev.findIndex((t) => t.id === id);
      if (idx === -1) return prev;
      const next = prev.filter((t) => t.id !== id);

      if (userTriggered) {
        requestAnimationFrame(() => {
          const neighbor = next[idx] || next[idx - 1];
          if (neighbor) {
            buttonRefs.current.get(neighbor.id)?.focus();
          } else if (lastTriggerRef.current?.isConnected) {
            lastTriggerRef.current.focus();
          }
        });
      }

      return next;
    });
  }, []);

  const api = useMemo(
    () => ({
      success: (message, options) =>
        showToast(message, { ...options, type: "success" }),
      error: (message, options) =>
        showToast(message, { ...options, type: "error" }),
      info: (message, options) =>
        showToast(message, { ...options, type: "info" }),
    }),
    [showToast]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}

      <p id={liveLabelId} className="visually-hidden">
        Notification announcements
      </p>
      <div
        ref={liveRef}
        aria-live="polite"
        aria-labelledby={liveLabelId}
        className="visually-hidden"
      />

      <div
        ref={regionRef}
        role="region"
        aria-label="Notifications"
        className="toast-region"
        {...{ popover: "manual" }}
      >
        {toasts.map((toast) => (
          <ToastItem
            key={toast.id}
            toast={toast}
            onDismiss={dismissToast}
            onRegisterButton={registerButton}
          />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

/** Returns `{ success(message), error(message), info(message) }`. Must be used inside ToastProvider. */
export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return ctx;
}
