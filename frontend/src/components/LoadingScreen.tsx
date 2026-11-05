import { useEffect, useRef, useSyncExternalStore } from "react";
import { AnimatedPet } from "./AnimatedPet";
import { loadingStore } from "../services/loading";
import "./LoadingScreen.css";

export function LoadingScreen() {
  const visible = useSyncExternalStore(loadingStore.subscribe, loadingStore.getSnapshot);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // The top layer keeps feedback visible above native material dialogs,
    // without moving focus or preventing interaction with the current screen.
    if (visible) ref.current?.showPopover?.();
  }, [visible]);

  if (!visible) return null;
  return <div ref={ref} popover="manual" className="loading-screen" role="status" aria-live="polite" aria-atomic="true">
    <div className="loading-screen-card">
      <div className="loading-screen-icon" aria-hidden="true"><span className="loading-screen-ring" /><AnimatedPet species="dragon" size={60} /></div>
      <strong>Loading…</strong>
      <div className="loading-screen-dots" aria-hidden="true"><i /><i /><i /></div>
    </div>
  </div>;
}
