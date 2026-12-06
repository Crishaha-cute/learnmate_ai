import { ActionIcon } from "../components/ActionIcon";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Plus, RotateCw, Shuffle, Trash2, Pencil } from "lucide-react";
import { Modal } from "../components/Modal";
import { useWorkspace } from "../hooks/useWorkspace";
import { AnimatedPet } from "../components/AnimatedPet";
import { useDemo } from "../hooks/useDemo";
import type { Flashcard } from "../types/workspace";
import { deleteFlashcard, ensureFlashcard, saveFlashcard } from "../services/progress";
import { startCardSet } from "../services/continuation";
import { ApiError } from "../services/api";
import { AiFlashcards } from "../components/AiFlashcards";

export function FlashcardsPage() {
  const { profile } = useDemo();
  const { workspace, update, error, studyLoading, studyError, refreshStudyData } = useWorkspace();
  const navigate = useNavigate();
  const [editing, setEditing] = useState<Flashcard | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState("");
  const card = workspace.cards[Math.min(index, Math.max(0, workspace.cards.length - 1))];
  const move = (offset: number) => { setIndex((index + offset + workspace.cards.length) % workspace.cards.length); setMessage(""); };
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || !editing?.front.trim() || !editing.back.trim()) return;
    setBusy(true); setSaveError("");
    try {
      const value = await saveFlashcard({ ...editing, front: editing.front.trim(), back: editing.back.trim() });
      if (update(current => ({ ...current, cards: current.cards.some(item => item.id === value.id) ? current.cards.map(item => item.id === value.id ? value : item) : [...current.cards, value] }))) {
        setEditing(null); setMessage("Flashcard saved.");
      }
    } catch (err) { setSaveError(err instanceof Error ? err.message : "Could not save this card."); }
    finally { setBusy(false); }
  };
  const flip = async () => {
    if (!card || busy) return;
    setBusy(true); setSaveError("");
    try {
      if (!card.synced) await ensureFlashcard(card);
      const response = await startCardSet(card.id);
      navigate(`/learning/${response.data.id}?reveal=1`);
    } catch (err) { setSaveError(err instanceof Error ? err.message : "Could not start reviewing."); }
    finally { setBusy(false); }
  };
  const remove = async () => {
    if (!card || busy || !window.confirm("Delete this flashcard?")) return;
    setBusy(true); setSaveError("");
    try {
      await deleteFlashcard(card.id).catch(err => { if (!(err instanceof ApiError && err.status === 404)) throw err; });
      if (update(current => ({ ...current, cards: current.cards.filter(item => item.id !== card.id) }))) { setIndex(0); setMessage("Flashcard deleted."); }
    } catch (err) { setSaveError(err instanceof Error ? err.message : "Could not delete this card."); }
    finally { setBusy(false); }
  };
  return <div className="page feature-page">
    <div className="page-heading"><div><h1>Flashcards</h1></div><button className="primary-button compact" disabled={busy || studyLoading} onClick={() => { setSaveError(""); setAiOpen(true); }}><ActionIcon icon={Plus} label="Generate with AI" /></button></div>
    <AnimatedPet species={profile.petSpecies ?? "dragon"} animation={card ? "studying" : "idle"} size={110} />
    {message && <p className="notice" role="status">{message}</p>}
    <AiFlashcards open={aiOpen} onOpenChange={setAiOpen} hideTrigger />
    {studyLoading && <p role="status">Loading saved cards…</p>}
    {studyError && <p className="form-error" role="alert">{studyError} <button className="text-action" onClick={() => void refreshStudyData()}>Retry</button></p>}
    {!editing && (saveError || error) && <p className="form-error" role="alert">{saveError || error}</p>}
    {card ? <>
      <p className="storage-note">Card {Math.min(index, workspace.cards.length - 1) + 1} of {workspace.cards.length}</p>
      <button className="flashcard-surface" disabled={busy || studyLoading} aria-label="Show answer and start saved review" onClick={() => void flip()}><span>Question</span><strong>{card.front}</strong><small><RotateCw aria-hidden="true" /><span className="sr-only">Tap to flip</span></small></button>
      <div className="dialog-actions"><button className="secondary-button" disabled={busy} onClick={() => move(-1)} aria-label="Previous card"><ArrowLeft /></button><button className="secondary-button" onClick={() => { if (workspace.cards.length > 1) move(1 + Math.floor(Math.random() * (workspace.cards.length - 1))); }} disabled={busy || workspace.cards.length < 2}><ActionIcon icon={Shuffle} label="Shuffle" /></button><button className="secondary-button" disabled={busy} onClick={() => move(1)} aria-label="Next card"><ArrowRight /></button></div>
      <div className="dialog-actions"><button className="primary-button" disabled={busy || studyLoading} onClick={() => void flip()}>Review set</button><button className="secondary-button" disabled={busy} onClick={() => { setSaveError(""); setEditing({ ...card }); }}><ActionIcon icon={Pencil} label="Edit" /></button><button className="secondary-button danger-text" disabled={busy} onClick={() => void remove()}><ActionIcon icon={Trash2} label="Delete" /></button></div>
    </> : <section className="empty-state"><h2>No flashcards yet</h2><p>Tap + to generate flashcards with AI from a document or uploaded file.</p><button type="button" className="primary-button" disabled={busy || studyLoading} onClick={() => { setSaveError(""); setAiOpen(true); }}>Generate with AI</button></section>}
    {editing && <Modal title={workspace.cards.some(item => item.id === editing.id) ? "Edit flashcard" : "Create flashcard"} onClose={() => { if (!busy) setEditing(null); }}><form className="standard-form" onSubmit={save}><label>Question<textarea required maxLength={2000} rows={3} value={editing.front} onChange={event => setEditing({ ...editing, front: event.target.value })} /></label><label>Answer<textarea required maxLength={5000} rows={5} value={editing.back} onChange={event => setEditing({ ...editing, back: event.target.value })} /></label>{(saveError || error) && <p className="form-error" role="alert">{saveError || error}</p>}<button className="primary-button" disabled={busy}>{busy ? "Saving…" : "Save"}</button></form></Modal>}
  </div>;
}
