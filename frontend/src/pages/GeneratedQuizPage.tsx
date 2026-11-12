import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { Link, useParams } from "react-router-dom";
import { ProgressBar } from "../components/ProgressBar";
import { aiError, finishGeneratedQuiz, getGeneratedSession, saveGeneratedAnswer, type GeneratedSession } from "../services/ai";
import "../styles/learning-session.css";

export function GeneratedQuizPage() {
  const { sessionId = "" } = useParams();
  return <QuizSession key={sessionId} id={sessionId} />;
}
function QuizSession({ id }: { id: string }) {
  const [session, setSession] = useState<GeneratedSession | null>(null);
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(20);
  const lock = useRef(false);
  const timedOutPosition = useRef<number | null>(null);
  useEffect(() => {
    let active = true;
    getGeneratedSession(id).then(response => { if (active) { setSession(response.data); setAnswer(response.data.answers[response.data.position] ?? ""); setError(""); } }).catch(err => { if (active) setError(aiError(err)); });
    return () => { active = false; };
  }, [id, revision]);
  const save = useCallback(async (next?: number, finish = false, submittedAnswer = answer) => {
    if (!session || lock.current) return; lock.current = true; setBusy(true); setError("");
    try {
      let response = await saveGeneratedAnswer(id, session.position, submittedAnswer);
      if (finish) response = await finishGeneratedQuiz(id);
      else if (next !== undefined) response = await saveGeneratedAnswer(id, next);
      setSession(response.data); setAnswer(response.data.answers[response.data.position] ?? "");
    } catch (err) { setError(aiError(err)); } finally { lock.current = false; setBusy(false); }
  }, [answer, id, session]);
  const questionPosition = session?.position;
  const quizCompleted = Boolean(session?.result);
  useEffect(() => {
    if (questionPosition === undefined || quizCompleted) return;
    timedOutPosition.current = null;
    const reset = window.setTimeout(() => setSecondsLeft(20), 0);
    const timer = window.setInterval(() => {
      setSecondsLeft(value => Math.max(0, value - 1));
    }, 1000);
    return () => { window.clearTimeout(reset); window.clearInterval(timer); };
  }, [questionPosition, quizCompleted]);
  useEffect(() => {
    if (secondsLeft !== 0 || !session || session.result || busy || lock.current || timedOutPosition.current === session.position) return;
    timedOutPosition.current = session.position;
    const next = session.position < session.questions.length - 1 ? session.position + 1 : undefined;
    void save(next, next === undefined, "");
  }, [secondsLeft, session, busy, save]);
  const question = session?.questions[session.position];
  const answerCount = session ? Object.values(session.answers).filter(value => value.trim()).length : 0;
  const timerState = secondsLeft <= 5 ? "is-danger" : secondsLeft <= 10 ? "is-warning" : "";
  return <div className="page feature-page learning-session-page"><div className="page-heading"><h1>{session?.title ?? "Quiz"}</h1><Link className="text-action" to="/quizzes">Quizzes</Link></div>
    {error && <p className="form-error" role="alert">{error} <button className="text-action" onClick={() => setRevision(value => value + 1)}>Reload</button></p>}
    {!session && !error && <p role="status">Loading quiz…</p>}
    {session?.result ? <section className="learning-quiz"><h2>Score: {session.result.score} / {session.result.total}</h2>{session.result.questions.map((result, index) => <article className="study-result" key={index}><h3>{index + 1}. {session.questions[index].prompt}</h3><p>{result.correct ? "Correct" : "Review this answer"}</p><p>Your answer: {result.answer}</p><p>Expected: {result.expected.join(", ")}</p><p className="note-content">{result.explanation}</p></article>)}<Link className="text-action" to="/quizzes">Back to quizzes</Link></section>
      : session && question && <section className="learning-quiz"><div className="quiz-session-topline"><div><p className="quiz-kicker">Question {session.position + 1} of {session.questions.length}</p><span className="quiz-type">{question.type.replaceAll("_", " ")}</span></div><div className={`quiz-timer ${timerState}`} role="timer" aria-label={`${secondsLeft} seconds remaining`}><span className="quiz-timer-ring" style={{ "--timer-progress": `${secondsLeft / 20 * 100}%` } as CSSProperties} /><strong>{secondsLeft}</strong><small>sec</small></div></div><ProgressBar value={(session.position + answerCount / session.questions.length) / session.questions.length * 100} label="Quiz progress" /><div className="quiz-progress-copy"><span>{answerCount} answered</span><span>{Math.round((session.position + answerCount / session.questions.length) / session.questions.length * 100)}% complete</span></div><h2 className="quiz-question-title">{question.prompt}</h2><form className="standard-form" onSubmit={event => { event.preventDefault(); void save(); }}>
        {question.options.length ? <fieldset disabled={busy} className="learning-answers"><legend className="sr-only">Answer</legend>{question.options.map((option, index) => <label className={answer === option ? "is-selected" : ""} key={option}><span className="answer-letter">{String.fromCharCode(65 + index)}</span><input type="radio" name="answer" checked={answer === option} onChange={() => setAnswer(option)} /><span>{option}</span></label>)}</fieldset> : <label>{question.type === "enumeration" ? "Answers (separate with commas or new lines)" : "Answer"}<textarea maxLength={4000} value={answer} onChange={event => setAnswer(event.target.value)} disabled={busy} /></label>}
        <div className="dialog-actions"><button type="button" className="secondary-button" disabled={busy || session.position === 0} onClick={() => void save(session.position - 1)}>Previous</button><button className="secondary-button" disabled={busy}>{busy ? "Saving…" : "Save answer"}</button>{session.position < session.questions.length - 1 ? <button type="button" className="primary-button" disabled={busy} onClick={() => void save(session.position + 1)}>Next</button> : <button type="button" className="primary-button" disabled={busy} onClick={() => void save(undefined, true)}>Finish quiz</button>}</div><p className="storage-note">Save before leaving. Answers are graded on the server.</p></form></section>}
  </div>;
}
