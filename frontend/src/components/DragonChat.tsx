import { useEffect, useId, useRef, useState } from "react";
import { MessageCircle, X, Minus } from "lucide-react";
import { AiAssistant } from "./AiAssistant";
import { PetArtwork } from "./PetArtwork";
import "./DragonChat.css";

/** Floating chatbot widget — authenticated AI tutor. */
export function DragonChat() {
  const [open, setOpen] = useState(false);
  const [hasOpened, setHasOpened] = useState(false);
  const widgetRef = useRef<HTMLDivElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const panelId = useId();
  const titleId = useId();

  useEffect(() => {
    if (!open) {
      if (restoreFocus.current) {
        launcherRef.current?.focus({ preventScroll: true });
        restoreFocus.current = false;
      }
      return;
    }
    setHasOpened(true);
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

  return (
    <div className="dragon-chat" ref={widgetRef}>
      {open && (
        <section
          id={panelId}
          className="dragon-chat-panel"
          role="dialog"
          aria-modal="false"
          aria-labelledby={titleId}
        >
          {/* Header */}
          <header className="dragon-chat-header">
            <div className="dragon-chat-header-avatar" aria-hidden="true">
              <PetArtwork species="dragon" size="sm" />
              <span className="dragon-chat-online" />
            </div>
            <div className="dragon-chat-heading">
              <h2 id={titleId}>LearnMate</h2>
              <p className="dragon-chat-status">
                <span className="status-dot" />
                AI Tutor · Online
              </p>
            </div>
            <div className="dragon-chat-header-actions">
              <button type="button" className="dragon-chat-minimize" onClick={close} aria-label="Minimize chat">
                <Minus aria-hidden="true" />
              </button>
              <button ref={closeRef} type="button" className="dragon-chat-close" onClick={close} aria-label="Close chat window">
                <X aria-hidden="true" />
              </button>
            </div>
          </header>

          {/* Body */}
          <div className="dragon-chat-body">
            <AiAssistant compact />
          </div>

          {/* Footer */}
          <footer className="dragon-chat-footer">
            <span>Powered by LearnMate AI</span>
          </footer>
        </section>
      )}

      {/* FAB launcher */}
      <button
        ref={launcherRef}
        type="button"
        className={`dragon-chat-launcher${open ? " is-open" : ""}${!hasOpened ? " has-pulse" : ""}`}
        aria-label={open ? "Close chat" : "Open chat"}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => (open ? close() : setOpen(true))}
      >
        <span className="dragon-chat-launcher-inner" aria-hidden="true">
          {open ? (
            <X className="launcher-icon" />
          ) : (
            <>
              <PetArtwork species="dragon" size="sm" />
              <span className="dragon-chat-badge">
                <MessageCircle />
              </span>
            </>
          )}
        </span>
      </button>
    </div>
  );
}
