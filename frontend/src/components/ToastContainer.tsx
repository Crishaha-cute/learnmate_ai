import { useEffect, useState } from "react";
import { dismissToast, subscribeToToasts, type ToastItem } from "../services/toast";
import { Toast } from "./Toast";

export function ToastContainer() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => subscribeToToasts(setToasts), []);

  if (toasts.length === 0) return null;

  return (
    <div className="toast-stack" aria-label="Notifications">
      {toasts.map((item) => (
        <Toast
          key={item.id}
          message={item.message}
          variant={item.variant}
          stacked
          onClose={() => dismissToast(item.id)}
        />
      ))}
    </div>
  );
}
