import { ActionIcon } from "../components/ActionIcon";
import { useMemo, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Pencil, Plus, RotateCw, Shuffle, Sparkles, Trash2 } from "lucide-react";
import { Modal } from "../components/Modal";
import { useWorkspace } from "../hooks/useWorkspace";
import { AnimatedPet } from "../components/AnimatedPet";
import { useDemo } from "../hooks/useDemo";
import type { Flashcard } from "../types/workspace";
import { deleteFlashcard, ensureFlashcard, saveFlashcard } from "../services/progress";
import { startCardSet } from "../services/continuation";
import { ApiError } from "../services/api";
import { toast } from "../services/toast";
import { AiFlashcards } from "../components/AiFlashcards";
import "../styles/flashcards.css";

export function FlashcardsPage() {
  const { profile } = useDemo();
  const { workspace, update, error, studyLoading, studyError, refreshStudyData } = useWorkspace();
  const navigate = useNavigate();
  const [editing, setEditing] = useState<Flashcard | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [selectedDeckId, setSelectedDeckId] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState("");

  const decks = useMemo(() => {
    const groups = new Map<string, { id: string; title: string; cards: Flashcard[]; latestAt: number }>();
    for (const item of workspace.cards) {
      const key = item.deckId || "saved";
      const createdTs = item.createdAt ? new Date(item.createdAt).getTime() : 0;
      const existing = groups.get(key);
      if (existing) {
        existing.cards.push(item);
        if (createdTs > existing.latestAt) existing.latestAt = createdTs;
      } else {
        groups.set(key, {
          id: key,
          title: item.deckTitle?.trim() || (key === "saved" ? "Saved flashcards" : "Flashcard set"),
          cards: [item],
          latestAt: createdTs,
        });
      }
    }
    return Array.from(groups.values()).sort((a, b) => b.latestAt - a.latestAt);
  }, [workspace.cards]);

  const activeDeck = decks.find((d) => d.id === selectedDeckId) ?? decks[0] ?? null;
  const activeCards = activeDeck?.cards ?? [];
  const totalCards = activeCards.length;
  const safeIndex = Math.min(index, Math.max(0, totalCards - 1));
  const card = activeCards[safeIndex];
  const progressPct = totalCards > 0 ? Math.round(((safeIndex + 1) / totalCards) * 100) : 0;

  const move = (offset: number) => {
    if (totalCards === 0) return;
    setFlipped(false);
    setIndex((safeIndex + offset + totalCards) % totalCards);
    setMessage("");
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || !editing?.front.trim() || !editing.back.trim()) return;
    setBusy(true);
    setSaveError("");
    try {
      const value = await saveFlashcard({ ...editing, front: editing.front.trim(), back: editing.back.trim() });
      if (
        update((current) => ({
          ...current,
          cards: current.cards.some((item) => item.id === value.id)
            ? current.cards.map((item) => (item.id === value.id ? value : item))
            : [...current.cards, value],
        }))
      ) {
        setEditing(null);
        setMessage("Flashcard saved.");
        toast.success("Flashcard saved.");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not save this card.";
      setSaveError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  const toggleFlip = () => {
    if (!card || busy || studyLoading) return;
    setFlipped((prev) => !prev);
  };

  const startReview = async () => {
    if (!card || busy) return;
    setBusy(true);
    setSaveError("");
    try {
      if (!card.synced) await ensureFlashcard(card);
      const response = await startCardSet(card.id);
      navigate(`/learning/${response.data.id}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not start reviewing.";
      setSaveError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!card || busy || !window.confirm("Delete this flashcard?")) return;
    setBusy(true);
    setSaveError("");
    try {
      await deleteFlashcard(card.id).catch((err) => {
        if (!(err instanceof ApiError && err.status === 404)) throw err;
      });
      if (update((current) => ({ ...current, cards: current.cards.filter((item) => item.id !== card.id) }))) {
        setFlipped(false);
        setIndex(0);
        setMessage("Flashcard deleted.");
        toast.success("Flashcard deleted.");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not delete this card.";
      setSaveError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page feature-page">
      {/* Header */}
      <div className="page-heading flex-wrap gap-3">
        <div>
          <h1 className="m-0">Flashcards</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 mb-0">
            Review your study deck or generate cards with AI from any document.
          </p>
        </div>
        <button
          type="button"
          className="primary-button compact inline-flex items-center gap-2 shrink-0"
          disabled={busy || studyLoading}
          onClick={() => {
            setSaveError("");
            setAiOpen(true);
          }}
        >
          <ActionIcon icon={Plus} label="Generate with AI" />
        </button>
      </div>

      {/* Companion + Deck Overview Strip */}
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-violet-100 bg-white/90 px-4 py-3 mb-4 shadow-sm">
        <div className="flex items-center gap-3 min-w-0">
          <div className="shrink-0">
            <AnimatedPet species={profile.petSpecies ?? "dragon"} animation={card ? "studying" : "idle"} size={64} />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold uppercase tracking-wide text-violet-700">
              {activeDeck ? activeDeck.title : "Study Deck"}
            </div>
            <div className="text-sm sm:text-base font-bold text-slate-900 truncate">
              {totalCards > 0
                ? `${totalCards} ${totalCards === 1 ? "flashcard" : "flashcards"} in this set`
                : "Ready to generate"}
            </div>
            <p className="text-xs text-slate-500 m-0 hidden sm:block">
              Tap a card to flip and record your review progress.
            </p>
          </div>
        </div>
        {totalCards > 0 && (
          <div className="text-right shrink-0">
            <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-violet-100 text-violet-800 text-xs font-bold">
              {safeIndex + 1} / {totalCards}
            </span>
          </div>
        )}
      </div>

      {decks.length > 1 && (
        <div
          className="flex items-center gap-2 overflow-x-auto pb-1 mb-4 sm:flex-wrap"
          role="tablist"
          aria-label="Flashcard sets"
        >
          {decks.map((deck) => {
            const isActive = deck.id === activeDeck?.id;
            return (
              <button
                key={deck.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  setSelectedDeckId(deck.id);
                  setIndex(0);
                  setFlipped(false);
                  setMessage("");
                }}
                className={`shrink-0 inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer transition ${
                  isActive
                    ? "bg-violet-600 text-white border-violet-600 shadow-sm"
                    : "bg-white text-slate-700 border-violet-200 hover:border-violet-400 hover:text-violet-700"
                }`}
              >
                <span className="max-w-[180px] truncate">{deck.title}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold ${
                    isActive ? "bg-white/20 text-white" : "bg-violet-50 text-violet-700"
                  }`}
                >
                  {deck.cards.length}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}

      <AiFlashcards
        open={aiOpen}
        onOpenChange={setAiOpen}
        hideTrigger
        onGenerated={(deckId) => {
          if (deckId) setSelectedDeckId(deckId);
          setIndex(0);
          setFlipped(false);
        }}
      />

      {studyLoading && <p role="status">Loading saved cards…</p>}
      {studyError && (
        <p className="form-error" role="alert">
          {studyError}{" "}
          <button className="text-action" onClick={() => void refreshStudyData()}>
            Retry
          </button>
        </p>
      )}
      {!editing && (saveError || error) && (
        <p className="form-error" role="alert">
          {saveError || error}
        </p>
      )}

      {card ? (
        <div className="space-y-3">
          {/* Progress + Card Management Bar */}
          <div className="flex items-center justify-between gap-3 px-1">
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-1.5">
                <span>
                  Card {safeIndex + 1} of {totalCards}
                </span>
                <span>{progressPct}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-violet-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-violet-600 transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                className="secondary-button compact"
                disabled={busy}
                onClick={() => {
                  setSaveError("");
                  setEditing({ ...card });
                }}
                aria-label="Edit flashcard"
                title="Edit flashcard"
              >
                <Pencil className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                className="secondary-button compact danger-text"
                disabled={busy}
                onClick={() => void remove()}
                aria-label="Delete flashcard"
                title="Delete flashcard"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Flashcard 3D Flip Surface */}
          <div className="flashcard-scene">
            <button
              type="button"
              className={`flashcard-flipper${flipped ? " is-flipped" : ""}`}
              disabled={busy || studyLoading}
              aria-pressed={flipped}
              aria-label={flipped ? "Show question" : "Show answer"}
              onClick={toggleFlip}
            >
              <div className="flashcard-face flashcard-face-front">
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-violet-100/80 text-violet-800 text-xs font-semibold uppercase tracking-wide">
                  Question
                </span>
                <strong className="text-base sm:text-xl leading-relaxed max-w-2xl px-2">
                  {card.front}
                </strong>
                <small className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                  <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Tap card to show answer</span>
                </small>
              </div>

              <div className="flashcard-face flashcard-face-back">
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-semibold uppercase tracking-wide">
                  Answer
                </span>
                <strong className="text-base sm:text-xl leading-relaxed max-w-2xl px-2">
                  {card.back}
                </strong>
                <small className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                  <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Tap card to show question</span>
                </small>
              </div>
            </button>
          </div>

          {/* Bottom Controls: Navigation + Primary Review Action */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 pt-1">
            <div className="grid grid-cols-3 sm:flex items-center gap-2">
              <button
                type="button"
                className="secondary-button inline-flex items-center justify-center gap-1.5 min-h-[44px]"
                disabled={busy || totalCards < 2}
                onClick={() => move(-1)}
                aria-label="Previous card"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span className="sm:hidden text-xs font-semibold">Prev</span>
              </button>
              <button
                type="button"
                className="secondary-button inline-flex items-center justify-center gap-1.5 min-h-[44px]"
                onClick={() => {
                  if (totalCards > 1) move(1 + Math.floor(Math.random() * (totalCards - 1)));
                }}
                disabled={busy || totalCards < 2}
                aria-label="Shuffle card"
              >
                <Shuffle className="w-4 h-4" aria-hidden="true" />
                <span className="text-xs font-semibold">Shuffle</span>
              </button>
              <button
                type="button"
                className="secondary-button inline-flex items-center justify-center gap-1.5 min-h-[44px]"
                disabled={busy || totalCards < 2}
                onClick={() => move(1)}
                aria-label="Next card"
              >
                <span className="sm:hidden text-xs font-semibold">Next</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              className="primary-button w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2"
              disabled={busy || studyLoading}
              onClick={() => void startReview()}
            >
              <RotateCw className="w-4 h-4" aria-hidden="true" />
              <span>Review set</span>
            </button>
          </div>
        </div>
      ) : (
        <section className="empty-state">
          <Sparkles className="w-8 h-8 text-violet-500 mx-auto" aria-hidden="true" />
          <h2>No flashcards yet</h2>
          <p className="max-w-md mx-auto">
            Tap + or click below to generate flashcards with AI from an existing document or a newly uploaded file.
          </p>
          <button
            type="button"
            className="primary-button inline-flex items-center gap-2"
            disabled={busy || studyLoading}
            onClick={() => {
              setSaveError("");
              setAiOpen(true);
            }}
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            <span>Generate with AI</span>
          </button>
        </section>
      )}

      {editing && (
        <Modal
          title={workspace.cards.some((item) => item.id === editing.id) ? "Edit flashcard" : "Create flashcard"}
          onClose={() => {
            if (!busy) setEditing(null);
          }}
        >
          <form className="standard-form" onSubmit={save}>
            <label>
              Question
              <textarea
                required
                maxLength={2000}
                rows={3}
                value={editing.front}
                onChange={(event) => setEditing({ ...editing, front: event.target.value })}
              />
            </label>
            <label>
              Answer
              <textarea
                required
                maxLength={5000}
                rows={5}
                value={editing.back}
                onChange={(event) => setEditing({ ...editing, back: event.target.value })}
              />
            </label>
            {(saveError || error) && (
              <p className="form-error" role="alert">
                {saveError || error}
              </p>
            )}
            <button className="primary-button" disabled={busy}>
              {busy ? "Saving…" : "Save"}
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}
