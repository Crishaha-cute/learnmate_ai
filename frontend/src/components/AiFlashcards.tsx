import { useState } from "react";
import { Modal } from "./Modal";
import { MaterialSelect } from "./MaterialSelect";
import { aiError, generateFlashcards } from "../services/ai";
import { useWorkspace } from "../hooks/useWorkspace";

export function AiFlashcards() {
  const { refreshStudyData } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [source, setSource] = useState<number>();
  const [count, setCount] = useState(10);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  return <><button className="secondary-button compact" onClick={() => { setError(""); setOpen(true); }}>Generate with AI</button>{status && <p role="status">{status}</p>}{open && <Modal title="Generate flashcards" onClose={() => { if (!busy) setOpen(false); }}><form className="standard-form" onSubmit={async event => {
    event.preventDefault(); if (busy || !source) return; setBusy(true); setError("");
    try { await generateFlashcards(source, count); await refreshStudyData(); setOpen(false); setStatus(`${count} flashcards saved.`); }
    catch (err) { setError(aiError(err)); } finally { setBusy(false); }
  }}><fieldset disabled={busy} className="library-fields"><MaterialSelect value={source} onChange={setSource} /><label>Cards<input type="number" min={1} max={30} required value={count} onChange={event => setCount(Number(event.target.value))} /></label><p className="storage-note">Uses the selected document with Gemini.</p>{error && <p className="form-error" role="alert">{error}</p>}<button className="primary-button">{busy ? "Generating…" : "Generate"}</button></fieldset></form></Modal>}</>;
}
