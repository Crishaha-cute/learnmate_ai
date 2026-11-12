import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

export function Modal({ title, onClose, children, animated = false, headerActions }: { title: string; onClose: () => void; children: ReactNode; animated?: boolean; headerActions?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const closing = useRef(false);
  const closeTimer = useRef<number | undefined>(undefined);
  const titleId = useId();
  const finishClose = () => {
    window.clearTimeout(closeTimer.current);
    onClose();
  };
  const requestClose = () => {
    if (!animated) { onClose(); return; }
    if (closing.current) return;
    closing.current = true;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      finishClose();
      return;
    }
    if (ref.current) ref.current.dataset.closing = "true";
    // Fallback if animation events are interrupted by a browser preference change.
    closeTimer.current = window.setTimeout(finishClose, 350);
  };
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.showModal();
    return () => {
      window.clearTimeout(closeTimer.current);
      dialog.close();
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);
  return <dialog ref={ref} className={`app-dialog${animated ? " task-dialog" : ""}`} aria-labelledby={titleId} onCancel={event => { event.preventDefault(); requestClose(); }} onClick={event => { if (event.target === event.currentTarget) requestClose(); }} onAnimationEnd={event => { if (event.target === event.currentTarget && event.animationName === "task-dialog-out" && closing.current) finishClose(); }}>
    <header><h2 id={titleId}>{title}</h2><div className="dialog-header-actions">{headerActions}<button type="button" className="icon-button" onClick={requestClose} aria-label="Close dialog"><X /></button></div></header>
    {children}
  </dialog>;
}
