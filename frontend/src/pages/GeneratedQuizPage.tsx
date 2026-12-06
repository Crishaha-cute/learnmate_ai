import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { Link, useParams } from "react-router-dom";
import { ProgressBar } from "../components/ProgressBar";
import { AnimatedPet } from "../components/AnimatedPet";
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
  const [choiceFeedback, setChoiceFeedback] = useState<boolean | null>(null);
  const lock = useRef(false);
  const timedOutPosition = useRef<number | null>(null);
  const advanceTimeout = useRef<number | null>(null);
  useEffect(() => {
    let active = true;
    getGeneratedSession(id).then(response => { if (active) { setSession(response.data); setAnswer(response.data.answers[response.data.position] ?? ""); setChoiceFeedback(null); setError(""); } }).catch(err => { if (active) setError(aiError(err)); });
    return () => { active = false; if (advanceTimeout.current) window.clearTimeout(advanceTimeout.current); };
  }, [id, revision]);
  const save = useCallback(async (next?: number, finish = false, submittedAnswer = answer) => {
    if (!session || lock.current) return; lock.current = true; setBusy(true); setError("");
    try {
      let response = await saveGeneratedAnswer(id, session.position, submittedAnswer, next);
      if (finish) response = await finishGeneratedQuiz(id);
      setSession(response.data); setAnswer(response.data.answers[response.data.position] ?? "");
        return response.data;
    } catch (err) { setError(aiError(err)); } finally { lock.current = false; setBusy(false); }
  }, [answer, id, session]);
  const questionPosition = session?.position;
  const quizCompleted = Boolean(session?.result);
  useEffect(() => {
    if (questionPosition === undefined || quizCompleted) return;
    const resetFeedback = window.setTimeout(() => setChoiceFeedback(null), 0);
    timedOutPosition.current = null;
    const reset = window.setTimeout(() => setSecondsLeft(20), 0);
    const timer = window.setInterval(() => {
      setSecondsLeft(value => Math.max(0, value - 1));
    }, 1000);
    return () => { window.clearTimeout(resetFeedback); window.clearTimeout(reset); window.clearInterval(timer); };
  }, [questionPosition, quizCompleted]);
  useEffect(() => {
    if (secondsLeft !== 0 || !session || session.result || busy || lock.current || choiceFeedback !== null || timedOutPosition.current === session.position) return;
    timedOutPosition.current = session.position;
    const isChoice = Boolean(session.questions[session.position]?.options.length);
    const submitted = !isChoice && answer.trim() ? answer : "";
    const next = session.position < session.questions.length - 1 ? session.position + 1 : undefined;
    void save(next, next === undefined, submitted);
  }, [secondsLeft, session, busy, choiceFeedback, answer, save]);
  const question = session?.questions[session.position];
  const isChoiceQuestion = Boolean(question?.options.length);
  const selectChoice = async (option: string) => {
    if (!session || busy || choiceFeedback !== null) return;
    setAnswer(option);
    const response = await save(undefined, false, option);
    if (!response?.feedback) return;
    setChoiceFeedback(response.feedback.correct);
    const next = session.position < session.questions.length - 1 ? session.position + 1 : undefined;
    advanceTimeout.current = window.setTimeout(() => {
      void save(next, next === undefined, option);
    }, 650);
  };
  const answerCount = session ? Object.values(session.answers).filter(value => value.trim()).length : 0;
  const timerState = secondsLeft <= 5 ? "is-danger" : secondsLeft <= 10 ? "is-warning" : "";
  return <div className="page feature-page learning-session-page"><div className="page-heading"><h1>{session?.title ?? "Quiz"}</h1><Link className="text-action" to="/quizzes">Quizzes</Link></div>
    {error && <p className="form-error" role="alert">{error} <button className="text-action" onClick={() => setRevision(value => value + 1)}>Reload</button></p>}
    {!session && !error && <div className="quiz-loading-card" role="status" aria-live="polite">
      <div className="quiz-loading-art" aria-hidden="true"><span className="quiz-loading-ring" /><AnimatedPet species="dragon" animation="studying" size={88} /></div>
      <strong>Preparing your quiz</strong>
      <span>Getting your next challenge ready…</span>
      <div className="quiz-loading-dots" aria-hidden="true"><i /><i /><i /></div>
    </div>}
    {session?.result ? <section className="learning-quiz"><h2>Score: {session.result.score} / {session.result.total}</h2>{session.result.questions.map((result, index) => <article className="study-result" key={index}><h3>{index + 1}. {session.questions[index].prompt}</h3><p>{result.correct ? "Correct" : "Wrong"}</p><p>Your answer: {result.answer || "No answer"}</p><p>Expected: {result.expected.join(", ")}</p><p className="note-content">{result.explanation}</p></article>)}<Link className="text-action" to="/quizzes">Back to quizzes</Link></section>
      : session && question && <section className="learning-quiz" key={session.position}><div className="quiz-session-topline"><div><p className="quiz-kicker">Question {session.position + 1} of {session.questions.length}</p><span className="quiz-type">{question.type.replaceAll("_", " ")}</span></div><div className={`quiz-timer ${timerState}`} role="timer" aria-label={`${secondsLeft} seconds remaining`}><span className="quiz-timer-ring" style={{ "--timer-progress": `${secondsLeft / 20 * 100}%` } as CSSProperties} /><strong>{secondsLeft}</strong><small>sec</small></div></div><ProgressBar value={(session.position + answerCount / session.questions.length) / session.questions.length * 100} label="Quiz progress" /><div className="quiz-progress-copy"><span>{answerCount} answered</span><span>{Math.round((session.position + answerCount / session.questions.length) / session.questions.length * 100)}% complete</span></div><h2 className="quiz-question-title">{question.prompt}</h2><form className="standard-form" onSubmit={event => { event.preventDefault(); if (session.position < session.questions.length - 1) void save(session.position + 1); else void save(undefined, true); }}>
        {isChoiceQuestion ? <><fieldset disabled={busy || choiceFeedback !== null} className="learning-answers"><legend className="sr-only">Answer</legend>{question.options.map(option => <label className={`${answer === option ? "is-selected " : ""}${answer === option && choiceFeedback === true ? "is-correct" : ""}${answer === option && choiceFeedback === false ? "is-wrong" : ""}`} key={option}><input type="radio" name="answer" checked={answer === option} onChange={() => void selectChoice(option)} /><span>{option}</span></label>)}</fieldset>{choiceFeedback !== null && <p className={`choice-feedback ${choiceFeedback ? "is-correct" : "is-wrong"}`} role="status">{choiceFeedback ? "Correct! Moving on…" : "Not quite. Moving on…"}</p>}</> : <label>{question.type === "enumeration" ? "Answers (separate with commas or new lines)" : "Answer"}<textarea maxLength={4000} value={answer} onChange={event => setAnswer(event.target.value)} disabled={busy} /></label>}
        {!isChoiceQuestion && <><div className="dialog-actions">{session.position < session.questions.length - 1 ? <button type="button" className="primary-button" disabled={busy} onClick={() => void save(session.position + 1)}>{busy ? "Saving…" : "Next"}</button> : <button type="button" className="primary-button" disabled={busy} onClick={() => void save(undefined, true)}>{busy ? "Saving…" : "Finish quiz"}</button>}</div></>}</form></section>}
  </div>;
}
