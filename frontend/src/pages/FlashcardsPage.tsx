import { ActionIcon } from "../components/ActionIcon";
import { useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, Plus, RotateCw, Shuffle, Trash2, Pencil } from "lucide-react";
import { Modal } from "../components/Modal";
import { useWorkspace } from "../hooks/useWorkspace";
import { AnimatedPet } from "../components/AnimatedPet";
import { useDemo } from "../hooks/useDemo";
import type { Flashcard } from "../types/workspace";

export function FlashcardsPage() {
  const { profile } = useDemo();
  const { workspace, update, completeStudy, error } = useWorkspace();
  const [editing, setEditing] = useState<Flashcard | null>(null);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [message, setMessage] = useState("");
  const card = workspace.cards[Math.min(index, Math.max(0, workspace.cards.length - 1))];
  const move = (offset: number) => { setIndex((index + offset + workspace.cards.length) % workspace.cards.length); setFlipped(false); setMessage(""); };
  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!editing?.front.trim() || !editing.back.trim()) return;
    const value = { ...editing, front: editing.front.trim(), back: editing.back.trim(), createdAt: editing.createdAt ?? (workspace.cards.some(card => card.id === editing.id) ? undefined : new Date().toISOString()) };
    if (update(current => ({ ...current, cards: current.cards.some(item => item.id === value.id) ? current.cards.map(item => item.id === value.id ? value : item) : [...current.cards, value] }))) {
      setEditing(null); setMessage("Flashcard saved."); setFlipped(false);
    }
  };
  return <div className="page feature-page">
    <div className="page-heading"><div><h1>Flashcards</h1></div><button className="primary-button compact" onClick={() => setEditing({ id: crypto.randomUUID(), front: "", back: "" })}><ActionIcon icon={Plus} label="Add card" /></button></div>
    <AnimatedPet species={profile.petSpecies ?? "dragon"} animation={card ? "studying" : "idle"} size={110} />
    {message && <p className="notice" role="status">{message}</p>}
    {card ? <>
      <p className="storage-note">Card {Math.min(index, workspace.cards.length - 1) + 1} of {workspace.cards.length}</p>
      <button className="flashcard-surface" aria-label={flipped ? "Show question" : "Show answer"} onClick={() => setFlipped(value => !value)}><span>{flipped ? "Answer" : "Question"}</span><strong>{flipped ? card.back : card.front}</strong><small><RotateCw aria-hidden="true" /><span className="sr-only">Tap to flip</span></small></button>
      <div className="dialog-actions"><button className="secondary-button" onClick={() => move(-1)} aria-label="Previous card"><ArrowLeft /></button><button className="secondary-button" onClick={() => { if (workspace.cards.length > 1) move(1 + Math.floor(Math.random() * (workspace.cards.length - 1))); }} disabled={workspace.cards.length < 2}><ActionIcon icon={Shuffle} label="Shuffle" /></button><button className="secondary-button" onClick={() => move(1)} aria-label="Next card"><ArrowRight /></button></div>
      <div className="dialog-actions"><button className="primary-button" disabled={!flipped} onClick={() => { if (completeStudy(`card:${card.id}`, card.front)) { move(1); setMessage("Reviewed. Counts once daily."); } }}>Mark reviewed</button><button className="secondary-button" onClick={() => setEditing({ ...card })}><ActionIcon icon={Pencil} label="Edit" /></button><button className="secondary-button danger-text" onClick={() => { if (window.confirm("Delete this flashcard?") && update(current => ({ ...current, cards: current.cards.filter(item => item.id !== card.id) }))) { setIndex(0); setFlipped(false); setMessage("Flashcard deleted."); } }}><ActionIcon icon={Trash2} label="Delete" /></button></div>
    </> : <section className="empty-state"><h2>No flashcards yet</h2><p>Add a question and answer.</p></section>}
    {editing && <Modal title={workspace.cards.some(item => item.id === editing.id) ? "Edit flashcard" : "Create flashcard"} onClose={() => setEditing(null)}><form className="standard-form" onSubmit={save}><label>Question<textarea required maxLength={2000} rows={3} value={editing.front} onChange={event => setEditing({ ...editing, front: event.target.value })} /></label><label>Answer<textarea required maxLength={5000} rows={5} value={editing.back} onChange={event => setEditing({ ...editing, back: event.target.value })} /></label>{error && <p className="form-error" role="alert">{error}</p>}<button className="primary-button">Save</button></form></Modal>}
  </div>;
}
