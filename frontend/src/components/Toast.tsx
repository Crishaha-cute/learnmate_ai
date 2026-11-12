import { X } from "lucide-react";
import { useEffect } from "react";

export function Toast({ message, onClose }: { message: string; onClose: () => void }) {
  useEffect(() => {
    const timeout = window.setTimeout(onClose, 6500);
    return () => window.clearTimeout(timeout);
  }, [message, onClose]);

  return <div className="toast toast-error" role="alert" aria-live="assertive">
    <span className="toast-indicator" aria-hidden="true">!</span>
    <p>{message}</p>
    <button type="button" className="toast-close" aria-label="Dismiss notification" onClick={onClose}><X aria-hidden="true" /></button>
  </div>;
}
