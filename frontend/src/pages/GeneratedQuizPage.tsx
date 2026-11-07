import { useEffect, useRef, useState } from "react";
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
  const lock = useRef(false);
  useEffect(() => {
    let active = true;
    getGeneratedSession(id).then(response => { if (active) { setSession(response.data); setAnswer(response.data.answers[response.data.position] ?? ""); setError(""); } }).catch(err => { if (active) setError(aiError(err)); });
    return () => { active = false; };
  }, [id, revision]);
  const save = async (next?: number, finish = false) => {
    if (!session || lock.current) return; lock.current = true; setBusy(true); setError("");
    try {
      let response = await saveGeneratedAnswer(id, session.position, answer);
      if (finish) response = await finishGeneratedQuiz(id);
      else if (next !== undefined) response = await saveGeneratedAnswer(id, next);
      setSession(response.data); setAnswer(response.data.answers[response.data.position] ?? "");
    } catch (err) { setError(aiError(err)); } finally { lock.current = false; setBusy(false); }
  };
  const question = session?.questions[session.position];
  return <div className="page feature-page learning-session-page"><div className="page-heading"><h1>{session?.title ?? "Quiz"}</h1><Link className="text-action" to="/quizzes">Quizzes</Link></div>
    {error && <p className="form-error" role="alert">{error} <button className="text-action" onClick={() => setRevision(value => value + 1)}>Reload</button></p>}
    {!session && !error && <p role="status">Loading quiz…</p>}
    {session?.result ? <section className="learning-quiz"><h2>Score: {session.result.score} / {session.result.total}</h2>{session.result.questions.map((result, index) => <article className="study-result" key={index}><h3>{index + 1}. {session.questions[index].prompt}</h3><p>{result.correct ? "Correct" : "Review this answer"}</p><p>Your answer: {result.answer}</p><p>Expected: {result.expected.join(", ")}</p><p className="note-content">{result.explanation}</p></article>)}<Link className="text-action" to="/quizzes">Back to quizzes</Link></section>
      : session && question && <section className="learning-quiz"><p>Question {session.position + 1} of {session.questions.length} · {question.type.replaceAll("_", " ")}</p><ProgressBar value={Object.values(session.answers).filter(value => value.trim()).length / session.questions.length * 100} label="Answers saved" /><h2 className="quiz-question-title">{question.prompt}</h2><form className="standard-form" onSubmit={event => { event.preventDefault(); void save(); }}>
        {question.options.length ? <fieldset disabled={busy} className="learning-answers"><legend className="sr-only">Answer</legend>{question.options.map(option => <label key={option}><input type="radio" name="answer" checked={answer === option} onChange={() => setAnswer(option)} />{option}</label>)}</fieldset> : <label>{question.type === "enumeration" ? "Answers (separate with commas or new lines)" : "Answer"}<textarea maxLength={4000} value={answer} onChange={event => setAnswer(event.target.value)} disabled={busy} /></label>}
        <div className="dialog-actions"><button type="button" className="secondary-button" disabled={busy || session.position === 0} onClick={() => void save(session.position - 1)}>Previous</button><button className="secondary-button" disabled={busy}>{busy ? "Saving…" : "Save answer"}</button>{session.position < session.questions.length - 1 ? <button type="button" className="primary-button" disabled={busy} onClick={() => void save(session.position + 1)}>Next</button> : <button type="button" className="primary-button" disabled={busy} onClick={() => void save(undefined, true)}>Finish quiz</button>}</div><p className="storage-note">Save before leaving. Answers are graded on the server.</p></form></section>}
  </div>;
}
