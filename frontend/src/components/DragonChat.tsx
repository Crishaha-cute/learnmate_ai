import { useEffect, useId, useRef, useState } from "react";
import { MessageCircle, Send, X } from "lucide-react";
import { PetArtwork } from "./PetArtwork";
import "./DragonChat.css";

/** Chat shell only: no network requests, message submission, or generated replies. */
export function DragonChat() {
  const [open, setOpen] = useState(false);
  const widgetRef = useRef<HTMLDivElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const panelId = useId();
  const titleId = useId();
  const statusId = useId();

  useEffect(() => {
    if (!open) {
      if (restoreFocus.current) {
        launcherRef.current?.focus({ preventScroll: true });
        restoreFocus.current = false;
      }
      return;
    }
    closeRef.current?.focus({ preventScroll: true });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      restoreFocus.current = true;
      setOpen(false);
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !widgetRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  const close = () => {
    restoreFocus.current = true;
    setOpen(false);
  };

  return <div className="dragon-chat" ref={widgetRef}>
    {open && <section id={panelId} className="dragon-chat-panel" role="dialog" aria-modal="false" aria-labelledby={titleId} aria-describedby={statusId}>
      <header className="dragon-chat-header">
        <div aria-hidden="true"><PetArtwork species="dragon" size="sm" /></div>
        <div className="dragon-chat-heading"><h2 id={titleId}>Dragon Chat</h2><p>Study companion</p></div>
        <button ref={closeRef} type="button" className="dragon-chat-close" onClick={close} aria-label="Close chat window"><X aria-hidden="true" /></button>
      </header>
      <div className="dragon-chat-body">
        <div className="dragon-chat-intro"><PetArtwork species="dragon" size="md" /><h3>Your study buddy is here</h3></div>
        <div className="dragon-chat-bubble"><p id={statusId}>Chat is not connected yet. Sending messages and replies are disabled for now.</p></div>
      </div>
      <div className="dragon-chat-composer">
        <label className="sr-only" htmlFor={`${panelId}-message`}>Message (currently unavailable)</label>
        <textarea id={`${panelId}-message`} rows={2} disabled aria-describedby={statusId} placeholder="Chat will be available here" />
        <button type="button" disabled aria-label="Send message (currently unavailable)"><Send aria-hidden="true" /></button>
      </div>
    </section>}
    <button ref={launcherRef} type="button" className="dragon-chat-launcher" aria-label={open ? "Close dragon chat" : "Open dragon chat"} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? panelId : undefined} onClick={() => open ? close() : setOpen(true)}>
      <span aria-hidden="true"><PetArtwork species="dragon" size="sm" /><span className="dragon-chat-badge"><MessageCircle /></span></span>
    </button>
  </div>;
}
