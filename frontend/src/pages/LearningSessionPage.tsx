import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, RotateCw } from "lucide-react";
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
      setSession((await updateContinuingSession(id, action)).data);
      if (params.has("reveal")) setParams({}, { replace: true });
      if (action.action === "review") void refreshStudyData();
    } catch (err) { setError(err instanceof Error ? err.message : "Could not save your progress."); }
    finally { lock.current = false; setBusy(false); }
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
  return <div className="page feature-page learning-session-page">
    <Link className="learning-back text-action" to="/learning"><ArrowLeft aria-hidden="true" />All sessions</Link>
    {loading ? <div className="continue-skeleton" role="status" aria-label="Loading saved session"><div className="continue-skeleton-card"><i /><div><i /><i /><i /></div></div></div> : session && <>
      <div className="page-heading"><div><h1>{session.title}</h1><p>{session.type === "quiz" ? "Practice quiz" : "Flashcard review"}</p></div></div>
      <div className="learning-progress"><ProgressBar value={session.progress_percent} label="Session completion" /><span>{session.completed} of {session.total} {session.type === "quiz" ? "questions" : "cards"}</span></div>
      {session.completed_at ? <section className="learning-complete" aria-labelledby="session-complete-title"><Check aria-hidden="true" /><h2 id="session-complete-title">Session complete</h2>{session.result && <p>{session.result.correct ? "Correct!" : session.result.explanation}</p>}<p>Your progress is saved.</p><Link className="primary-button" to="/dashboard">Back to Home</Link></section>
        : session.type === "quiz" ? <section className="learning-quiz" aria-labelledby="session-question"><h2 id="session-question">{session.question}</h2><div className="learning-answers" role="group" aria-labelledby="session-question">{session.options?.map((option, index) => <button className={`secondary-button${session.answer === index ? " is-selected" : ""}`} key={option} aria-pressed={session.answer === index} disabled={busy} onClick={() => void update({ action: "answer", answer: index })}>{option}{session.answer === index && <Check aria-hidden="true" />}</button>)}</div><button className="primary-button" disabled={busy || session.answer === null || session.answer === undefined} onClick={() => void finishQuiz()}>Finish quiz</button><p className="storage-note" role="status">{busy ? "Saving…" : error ? "" : "Progress saved"}</p></section>
          : session.card ? <section className="learning-flashcards" aria-label="Flashcard session"><p className="storage-note">Card {session.position} of {session.available}</p><div className="flashcard-scene"><button type="button" className={`flashcard-flipper${session.revealed ? " is-flipped" : ""}`} disabled={busy} aria-pressed={Boolean(session.revealed)} aria-label={session.revealed ? "Show question" : "Show answer"} onClick={() => void update({ action: session.revealed ? "hide" : "reveal", card_id: session.card!.id })}><div className="flashcard-face flashcard-face-front"><span className="inline-flex items-center px-3 py-1 rounded-full bg-violet-100/80 text-violet-800 text-xs font-semibold uppercase tracking-wide">Question</span><strong className="text-base sm:text-xl leading-relaxed max-w-2xl px-2">{session.card.front}</strong><small className="inline-flex items-center gap-1.5 text-xs text-slate-500"><RotateCw className="w-3.5 h-3.5" aria-hidden="true" /><span>Tap to flip</span></small></div><div className="flashcard-face flashcard-face-back"><span className="inline-flex items-center px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-semibold uppercase tracking-wide">Answer</span><strong className="text-base sm:text-xl leading-relaxed max-w-2xl px-2">{session.card.back}</strong><small className="inline-flex items-center gap-1.5 text-xs text-slate-500"><RotateCw className="w-3.5 h-3.5" aria-hidden="true" /><span>Answer revealed</span></small></div></button></div><div className="dialog-actions"><button className="secondary-button" aria-label="Previous card" disabled={busy} onClick={() => void update({ action: "previous", card_id: session.card!.id })}><ArrowLeft aria-hidden="true" /></button><button className="primary-button" disabled={busy || !session.revealed} onClick={() => void update({ action: "review", card_id: session.card!.id })}>Mark reviewed</button><button className="secondary-button" aria-label="Next card" disabled={busy} onClick={() => void update({ action: "next", card_id: session.card!.id })}><ArrowRight aria-hidden="true" /></button></div><p className="storage-note" role="status">{busy ? "Saving…" : error ? "" : "Progress saved"}</p></section>
            : <p className="notice">These cards are no longer available. <Link to="/flashcards">Manage flashcards</Link></p>}
    </>}
    {error && <p className="form-error" role="alert">{error} <button className="text-action" disabled={busy} onClick={() => setRevision(value => value + 1)}>Reload session</button></p>}
  </div>;
}
