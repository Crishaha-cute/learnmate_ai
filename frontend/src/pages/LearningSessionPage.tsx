import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, HelpCircle, RotateCw } from "lucide-react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ProgressBar } from "../components/ProgressBar";
import { getContinuingSession, updateContinuingSession } from "../services/continuation";
import { completePracticeQuiz } from "../services/progress";
import { useWorkspace } from "../hooks/useWorkspace";
import type { ContinuingSession, SessionAction } from "../types/continuation";
import "../styles/learning-session.css";
import "../styles/flashcards.css";

export function LearningSessionPage() {
  const { sessionId = "" } = useParams();
  return <SessionReview key={sessionId} id={sessionId} />;
}

function SessionReview({ id }: { id: string }) {
  const [params, setParams] = useSearchParams();
  const [revealOnOpen] = useState(() => params.get("reveal") === "1");
  const { refreshStudyData } = useWorkspace();
  const [session, setSession] = useState<ContinuingSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [difficultIds, setDifficultIds] = useState<string[]>([]);
  const lock = useRef(false);
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true); setError("");
      getContinuingSession(id).then(async response => {
        let value = response.data;
        if (revealOnOpen && !value.completed_at && value.card && !value.revealed) value = (await updateContinuingSession(id, { action: "reveal", card_id: value.card.id })).data;
        if (active) setSession(value);
      }).catch(err => { if (active) setError(err instanceof Error ? err.message : "Could not load this session."); })
        .finally(() => { if (active) setLoading(false); });
    }, 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [id, revision, revealOnOpen]);
  const update = async (action: SessionAction) => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError("");
    try {
      const nextSession = (await updateContinuingSession(id, action)).data;
      setSession(nextSession);
      if (params.has("reveal")) setParams({}, { replace: true });
      if (action.action === "review") {
        setDifficultIds(prev => prev.filter(cardId => cardId !== action.card_id));
        void refreshStudyData();
      }
    } catch (err) { setError(err instanceof Error ? err.message : "Could not save your progress."); }
    finally { lock.current = false; setBusy(false); }
  };
  const markNeedsReview = async () => {
    if (!session?.card || lock.current) return;
    const cardId = session.card.id;
    setDifficultIds(prev => (prev.includes(cardId) ? prev : [...prev, cardId]));
    await update({ action: "next", card_id: cardId });
  };
  const finishQuiz = async () => {
    if (lock.current || session?.answer === null || session?.answer === undefined) return;
    lock.current = true; setBusy(true); setError("");
    try {
      await completePracticeQuiz(id, session.answer);
      setSession((await getContinuingSession(id)).data);
    } catch (err) { setError(err instanceof Error ? err.message : "Could not finish this quiz."); }
    finally { lock.current = false; setBusy(false); }
  };
  const isFlashcards = session?.type !== "quiz";
  const currentIsDifficult = Boolean(session?.card && difficultIds.includes(session.card.id));

  return <div className="page feature-page learning-session-page">
    <div className="mb-4">
      <Link
        className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-violet-700 hover:text-violet-900 no-underline min-h-[36px]"
        to="/learning"
      >
        <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>All sessions</span>
      </Link>
    </div>

    {loading ? (
      <div className="continue-skeleton" role="status" aria-label="Loading saved session">
        <div className="continue-skeleton-card"><i /><div><i /><i /><i /></div></div>
      </div>
    ) : session && (
      <>
        <header className="mb-4 space-y-3">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <span className="inline-block text-[11px] font-bold uppercase tracking-wider text-violet-700">
                {isFlashcards ? "Flashcard review" : "Practice quiz"}
              </span>
              <h1 className="m-0 mt-0.5 text-xl sm:text-2xl font-bold tracking-tight text-slate-900 break-words">
                {session.title}
              </h1>
            </div>
            {isFlashcards && session.card && !session.completed_at && (
              <div className="text-xs sm:text-sm font-semibold text-slate-600 shrink-0">
                Card {session.position} of {session.available}
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <ProgressBar value={session.progress_percent} label="Session completion" />
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                {session.completed} of {session.total} {session.type === "quiz" ? "questions" : "cards reviewed"}
              </span>
              {isFlashcards && (
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    Known: {session.completed}
                  </span>
                  {difficultIds.length > 0 && (
                    <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                      <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      Needs review: {difficultIds.length}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        {session.completed_at ? (
          <section className="learning-complete max-w-xl mx-auto" aria-labelledby="session-complete-title">
            <Check aria-hidden="true" />
            <h2 id="session-complete-title">Session complete</h2>
            {session.result && <p>{session.result.correct ? "Correct!" : session.result.explanation}</p>}
            <p>All {session.total} {session.type === "quiz" ? "questions" : "cards"} reviewed and saved.</p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 mt-4">
              <Link className="primary-button" to={isFlashcards ? "/flashcards" : "/dashboard"}>
                {isFlashcards ? "Back to Flashcards" : "Back to Home"}
              </Link>
              <Link className="secondary-button" to="/learning">
                All sessions
              </Link>
            </div>
          </section>
        ) : session.type === "quiz" ? (
          <section className="learning-quiz" aria-labelledby="session-question">
            <h2 id="session-question">{session.question}</h2>
            <div className="learning-answers" role="group" aria-labelledby="session-question">
              {session.options?.map((option, index) => (
                <button
                  className={`secondary-button${session.answer === index ? " is-selected" : ""}`}
                  key={option}
                  aria-pressed={session.answer === index}
                  disabled={busy}
                  onClick={() => void update({ action: "answer", answer: index })}
                >
                  {option}
                  {session.answer === index && <Check aria-hidden="true" />}
                </button>
              ))}
            </div>
            <button
              className="primary-button"
              disabled={busy || session.answer === null || session.answer === undefined}
              onClick={() => void finishQuiz()}
            >
              Finish quiz
            </button>
            <p className="storage-note" role="status">{busy ? "Saving…" : error ? "" : "Progress saved"}</p>
          </section>
        ) : session.card ? (
          <section className="max-w-2xl mx-auto space-y-4" aria-label="Flashcard session">
            <div className="flashcard-scene">
              <button
                type="button"
                className={`flashcard-flipper${session.revealed ? " is-flipped" : ""}`}
                disabled={busy}
                aria-pressed={Boolean(session.revealed)}
                aria-label={session.revealed ? "Show question" : "Show answer"}
                onClick={() => void update({ action: session.revealed ? "hide" : "reveal", card_id: session.card!.id })}
              >
                <div className="flashcard-face flashcard-face-front">
                  <div className="w-full flex items-center justify-between gap-2">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-violet-100/80 text-violet-800 text-[11px] font-semibold uppercase tracking-wide">
                      Question
                    </span>
                    {currentIsDifficult && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-semibold">
                        Needs review
                      </span>
                    )}
                  </div>
                  <strong className="text-base sm:text-xl leading-relaxed max-w-xl px-1 my-auto">
                    {session.card.front}
                  </strong>
                  <small className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                    <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Tap card to flip</span>
                  </small>
                </div>

                <div className="flashcard-face flashcard-face-back">
                  <div className="w-full flex items-center justify-between gap-2">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-semibold uppercase tracking-wide">
                      Answer
                    </span>
                    {currentIsDifficult && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-semibold">
                        Needs review
                      </span>
                    )}
                  </div>
                  <strong className="text-base sm:text-xl leading-relaxed max-w-xl px-1 my-auto">
                    {session.card.back}
                  </strong>
                  <small className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                    <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Tap card to show question</span>
                  </small>
                </div>
              </button>
            </div>

            {/* Review Controls */}
            <div className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  className="primary-button w-full min-h-[46px] inline-flex items-center justify-center gap-2"
                  disabled={busy || !session.revealed}
                  onClick={() => void update({ action: "review", card_id: session.card!.id })}
                >
                  <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Mark as Known</span>
                </button>
                <button
                  type="button"
                  className="secondary-button w-full min-h-[46px] inline-flex items-center justify-center gap-2"
                  disabled={busy || !session.revealed}
                  onClick={() => void markNeedsReview()}
                >
                  <HelpCircle className="w-4 h-4 shrink-0 text-amber-600" aria-hidden="true" />
                  <span>Needs Review</span>
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  className="secondary-button min-h-[44px] inline-flex items-center justify-center gap-1.5 px-2"
                  aria-label="Previous card"
                  disabled={busy || (session.available ?? 0) < 2}
                  onClick={() => void update({ action: "previous", card_id: session.card!.id })}
                >
                  <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="text-xs sm:text-sm font-semibold">Prev</span>
                </button>
                <button
                  type="button"
                  className="secondary-button min-h-[44px] inline-flex items-center justify-center gap-1.5 px-2"
                  disabled={busy}
                  onClick={() => void update({ action: session.revealed ? "hide" : "reveal", card_id: session.card!.id })}
                >
                  <RotateCw className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="text-xs sm:text-sm font-semibold">Flip</span>
                </button>
                <button
                  type="button"
                  className="secondary-button min-h-[44px] inline-flex items-center justify-center gap-1.5 px-2"
                  aria-label="Next card"
                  disabled={busy || (session.available ?? 0) < 2}
                  onClick={() => void update({ action: "next", card_id: session.card!.id })}
                >
                  <span className="text-xs sm:text-sm font-semibold">Next</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
              </div>
            </div>

            <p className="text-center text-xs text-slate-500 m-0 pt-1" role="status">
              {busy
                ? "Saving…"
                : error
                ? ""
                : !session.revealed
                ? "Flip the card to mark it as Known or Needs Review."
                : "Progress saved"}
            </p>
          </section>
        ) : (
          <p className="notice">These cards are no longer available. <Link to="/flashcards">Manage flashcards</Link></p>
        )}
      </>
    )}

    {error && (
      <p className="form-error mt-3" role="alert">
        {error}{" "}
        <button className="text-action" disabled={busy} onClick={() => setRevision(value => value + 1)}>
          Reload session
        </button>
      </p>
    )}
  </div>;
}
