import { useEffect, useState } from "react";

export function Toast({ toast, onDismiss }) {
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    setExiting(false);
    const hideTimer = window.setTimeout(() => setExiting(true), 3000);
    const dismissTimer = window.setTimeout(() => onDismiss(toast.id), 3240);
    return () => {
      window.clearTimeout(hideTimer);
      window.clearTimeout(dismissTimer);
    };
  }, [toast.id, onDismiss]);

  const dismiss = () => {
    if (exiting) return;
    setExiting(true);
    window.setTimeout(() => onDismiss(toast.id), 240);
  };

  return (
    <div
      className={`toast ${exiting ? "toast--exit" : "toast--enter"}`}
      role="status"
      aria-live="polite"
    >
      <span className="toast-indicator" aria-hidden="true" />
      <span className="toast-message">{toast.message}</span>
      <button type="button" onClick={dismiss} aria-label="Dismiss notification">
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="m18 6-12 12M6 6l12 12" />
        </svg>
      </button>
    </div>
  );
}
