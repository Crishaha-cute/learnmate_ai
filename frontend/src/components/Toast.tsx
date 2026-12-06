import { AlertTriangle, Check, Info, X } from "lucide-react";
import { useEffect } from "react";
import type { ToastVariant } from "../services/toast";

export function Toast({
  message,
  variant = "error",
  stacked = false,
  onClose,
}: {
  message: string;
  variant?: ToastVariant;
  stacked?: boolean;
  onClose: () => void;
}) {
  useEffect(() => {
    const duration = variant === "error" ? 6500 : 4500;
    const timeout = window.setTimeout(onClose, duration);
    return () => window.clearTimeout(timeout);
  }, [message, variant, onClose]);

  const isAssertive = variant === "error" || variant === "warning";

  return (
    <div
      className={`toast toast-${variant}${stacked ? " toast-stacked" : ""}`}
      role={isAssertive ? "alert" : "status"}
      aria-live={isAssertive ? "assertive" : "polite"}
    >
      <span className="toast-indicator" aria-hidden="true">
        {variant === "success" ? (
          <Check className="w-4 h-4" />
        ) : variant === "warning" ? (
          <AlertTriangle className="w-4 h-4" />
        ) : variant === "info" ? (
          <Info className="w-4 h-4" />
        ) : (
          "!"
        )}
      </span>
      <p>{message}</p>
      <button type="button" className="toast-close" aria-label="Dismiss notification" onClick={onClose}>
        <X aria-hidden="true" />
      </button>
    </div>
  );
}
