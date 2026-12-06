import { useMemo, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Layers,
  Pencil,
  Plus,
  RotateCw,
  Search,
  Shuffle,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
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

type DeckSort = "newest" | "most_cards" | "az";

interface FlashcardDeck {
  id: string;
  title: string;
  cards: Flashcard[];
  latestAt: number;
}

function formatDeckDate(timestamp: number): string {
  if (!timestamp || Number.isNaN(timestamp)) return "Saved deck";
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export function FlashcardsPage() {
  const { profile } = useDemo();
  const { workspace, update, error, studyLoading, studyError, refreshStudyData } = useWorkspace();
  const navigate = useNavigate();

  const [editing, setEditing] = useState<Flashcard | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [selectedDeckId, setSelectedDeckId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<DeckSort>("newest");
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState("");

  const allDecks = useMemo<FlashcardDeck[]>(() => {
    const groups = new Map<string, FlashcardDeck>();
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
    return Array.from(groups.values());
  }, [workspace.cards]);

  const filteredDecks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matched = q
      ? allDecks.filter(
          (deck) =>
            deck.title.toLowerCase().includes(q) ||
            deck.cards.some(
              (c) => c.front.toLowerCase().includes(q) || c.back.toLowerCase().includes(q)
            )
        )
      : allDecks;

    return [...matched].sort((a, b) => {
      if (sortBy === "most_cards") return b.cards.length - a.cards.length || b.latestAt - a.latestAt;
      if (sortBy === "az") return a.title.localeCompare(b.title);
      return b.latestAt - a.latestAt;
    });
  }, [allDecks, searchQuery, sortBy]);

  const activeDeck = filteredDecks.find((d) => d.id === selectedDeckId) ?? filteredDecks[0] ?? null;
  const activeCards = activeDeck?.cards ?? [];
  const totalCards = activeCards.length;
  const safeIndex = Math.min(index, Math.max(0, totalCards - 1));
  const card = activeCards[safeIndex];
  const progressPct = totalCards > 0 ? Math.round(((safeIndex + 1) / totalCards) * 100) : 0;

  const selectDeck = (deckId: string) => {
    setSelectedDeckId(deckId);
    setIndex(0);
    setFlipped(false);
    setMessage("");
  };

  const move = (offset: number) => {
    if (totalCards === 0) return;
    setFlipped(false);
    setIndex((safeIndex + offset + totalCards) % totalCards);
    setMessage("");
  };

  const toggleFlip = () => {
    if (!card || busy || studyLoading) return;
    setFlipped((prev) => !prev);
  };

  const openCreateModal = () => {
    setSaveError("");
    setEditing({
      id: crypto.randomUUID(),
      deckId: activeDeck && activeDeck.id !== "saved" ? activeDeck.id : null,
      deckTitle: activeDeck && activeDeck.id !== "saved" ? activeDeck.title : null,
      front: "",
      back: "",
    });
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || !editing?.front.trim() || !editing.back.trim()) return;
    setBusy(true);
    setSaveError("");
    try {
      const value = await saveFlashcard({
        ...editing,
        front: editing.front.trim(),
        back: editing.back.trim(),
      });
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
    <div className="page feature-page flashcards-page">
      {/* Page Header */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-5">
        <div className="min-w-0">
          <h1 className="m-0 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Flashcards
          </h1>
          <p className="text-sm text-slate-500 mt-1 mb-0">
            Organize study sets, flip cards for active recall, or generate decks with AI.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 shrink-0">
          <button
            type="button"
            className="secondary-button min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 text-xs sm:text-sm"
            disabled={busy || studyLoading}
            onClick={openCreateModal}
          >
            <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>New card</span>
          </button>
          <button
            type="button"
            className="primary-button min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 text-xs sm:text-sm"
            disabled={busy || studyLoading}
            onClick={() => {
              setSaveError("");
              setAiOpen(true);
            }}
          >
            <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Generate with AI</span>
          </button>
        </div>
      </header>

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

      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}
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

      {workspace.cards.length > 0 ? (
        <>
          {/* Search & Sort Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 mb-5">
            <div className="relative flex-1 min-w-0">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setIndex(0);
                  setFlipped(false);
                }}
                placeholder="Search sets, questions, or answers…"
                aria-label="Search flashcard sets and cards"
                className="w-full min-h-[44px] pl-9 pr-9 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-700 bg-transparent border-0 cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <label className="sr-only" htmlFor="flashcard-deck-sort">
                Sort flashcard sets
              </label>
              <select
                id="flashcard-deck-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as DeckSort)}
                className="w-full sm:w-auto min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 focus:outline-none focus:border-violet-500"
              >
                <option value="newest">Newest first</option>
                <option value="most_cards">Most cards</option>
                <option value="az">Title A–Z</option>
              </select>
            </div>
          </div>

          {filteredDecks.length > 0 && card ? (
            <div className="grid grid-cols-1 lg:grid-cols-[290px_minmax(0,1fr)] gap-5 lg:gap-6 items-start">
              {/* Decks Sidebar (below study card on mobile, left column on desktop) */}
              <aside className="order-2 lg:order-1 min-w-0" aria-label="Flashcard sets">
                <div className="flex items-center justify-between gap-2 mb-2.5 px-0.5">
                  <h2 className="text-sm font-bold text-slate-800 m-0 flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-violet-600" aria-hidden="true" />
                    <span>Your Sets ({filteredDecks.length})</span>
                  </h2>
                  <span className="text-xs text-slate-500">
                    {workspace.cards.length} total cards
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
                  {filteredDecks.map((deck) => {
                    const isActive = deck.id === activeDeck?.id;
                    return (
                      <button
                        key={deck.id}
                        type="button"
                        onClick={() => selectDeck(deck.id)}
                        className={`w-full text-left rounded-xl border p-3.5 transition cursor-pointer ${
                          isActive
                            ? "border-violet-500 bg-violet-50/75 ring-1 ring-violet-200 shadow-sm"
                            : "border-slate-200 bg-white hover:border-violet-300 hover:bg-violet-50/30"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-semibold text-sm text-slate-900 line-clamp-1">
                            {deck.title}
                          </span>
                          <span
                            className={`shrink-0 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                              isActive
                                ? "bg-violet-600 text-white"
                                : "bg-violet-50 text-violet-700"
                            }`}
                          >
                            {deck.cards.length}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 mt-1.5 text-xs text-slate-500">
                          <span>{formatDeckDate(deck.latestAt)}</span>
                          <span className={isActive ? "font-semibold text-violet-700" : ""}>
                            {isActive ? "Studying" : "Open set"}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </aside>

              {/* Focused Study Stage (first on mobile, right column on desktop) */}
              <div className="order-1 lg:order-2 min-w-0 space-y-3.5">
                {/* Study Deck Bar */}
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-violet-100 bg-white px-4 py-3 shadow-sm">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="shrink-0 hidden xs:block sm:block">
                      <AnimatedPet
                        species={profile.petSpecies ?? "dragon"}
                        animation="studying"
                        size={48}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-violet-700">
                        Active Set
                      </div>
                      <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate m-0">
                        {activeDeck?.title}
                      </h2>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      className="secondary-button compact min-h-[38px]"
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
                      className="secondary-button compact danger-text min-h-[38px]"
                      disabled={busy}
                      onClick={() => void remove()}
                      aria-label="Delete flashcard"
                      title="Delete flashcard"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Progress Indicator */}
                <div className="px-0.5">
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

                {/* 3D Flip Flashcard */}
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
                      <strong className="text-base sm:text-xl leading-relaxed max-w-2xl px-1">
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
                      <strong className="text-base sm:text-xl leading-relaxed max-w-2xl px-1">
                        {card.back}
                      </strong>
                      <small className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                        <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Tap card to show question</span>
                      </small>
                    </div>
                  </button>
                </div>

                {/* Study Controls */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 pt-0.5">
                  <div className="grid grid-cols-3 sm:flex items-center gap-2">
                    <button
                      type="button"
                      className="secondary-button inline-flex items-center justify-center gap-1.5 min-h-[44px]"
                      disabled={busy || totalCards < 2}
                      onClick={() => move(-1)}
                      aria-label="Previous card"
                    >
                      <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                      <span className="text-xs font-semibold">Prev</span>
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
                      <span className="text-xs font-semibold">Next</span>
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
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
              <Search className="w-8 h-8 text-slate-400 mx-auto mb-2" aria-hidden="true" />
              <h2 className="text-base font-bold text-slate-900 m-0">No matching flashcards</h2>
              <p className="text-sm text-slate-500 mt-1 mb-4">
                Try a different search term or clear your filter.
              </p>
              <button
                type="button"
                className="secondary-button min-h-[42px]"
                onClick={() => setSearchQuery("")}
              >
                Clear search
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="rounded-2xl border border-violet-100 bg-white p-8 sm:p-10 text-center shadow-sm">
          <div className="mx-auto w-fit mb-2">
            <AnimatedPet species={profile.petSpecies ?? "dragon"} animation="idle" size={88} />
          </div>
          <h2 className="text-lg font-bold text-slate-900 m-0">No flashcards yet</h2>
          <p className="text-sm text-slate-500 max-w-md mx-auto mt-1.5 mb-5">
            Generate a flashcard set with AI from your documents or uploaded files, or create cards manually.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5">
            <button
              type="button"
              className="primary-button w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2"
              disabled={busy || studyLoading}
              onClick={() => {
                setSaveError("");
                setAiOpen(true);
              }}
            >
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              <span>Generate with AI</span>
            </button>
            <button
              type="button"
              className="secondary-button w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2"
              disabled={busy || studyLoading}
              onClick={openCreateModal}
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>New card</span>
            </button>
          </div>
        </div>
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
