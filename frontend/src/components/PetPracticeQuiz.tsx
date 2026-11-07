import { useEffect, useState } from "react";
import { AnimatedPet } from "./AnimatedPet";
import { useDemo } from "../hooks/useDemo";
import { checkPracticeAnswer, completePracticeQuiz, startPracticeQuiz } from "../services/progress";
import type { LearningSession, PracticeQuiz } from "../types/progress";

export function PetPracticeQuiz() {
  const { profile } = useDemo();
  const [quiz, setQuiz] = useState<PracticeQuiz | null>(null);
  const [result, setResult] = useState<LearningSession["result"]>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [practiceOnly, setPracticeOnly] = useState(false);
  useEffect(() => {
    let active = true;
    startPracticeQuiz().then(response => { if (active) { setQuiz(response.data); setResult(response.data.result); setError(""); } })
      .catch(err => { if (active) setError(err instanceof Error ? err.message : "Could not load practice."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [revision]);
  const answer = async (index: number) => {
    if (!quiz || busy || result) return;
    setBusy(true); setError("");
    try {
      if (practiceOnly) setResult((await checkPracticeAnswer(index)).data);
      else setResult((await completePracticeQuiz(quiz.id, index)).result);
    } catch (err) { setError(err instanceof Error ? err.message : "Could not save your answer."); }
    finally { setBusy(false); }
  };
  return <section className="pet-preview" aria-labelledby="sample-quiz-heading">
    <h2 id="sample-quiz-heading">Sample quiz</h2>
    <p>Counts once daily toward learning rewards.</p>
    <AnimatedPet key={result?.answer ?? "question"} species={profile.petSpecies ?? "dragon"} animation={result?.correct ? "happy" : result ? "idle" : "studying"} size={140} />
    {loading && <p role="status">Loading question…</p>}
    {error && <p className="form-error" role="alert">{error} {!quiz && <button className="text-action" onClick={() => { setLoading(true); setRevision(value => value + 1); }}>Retry</button>}</p>}
    {quiz && <><p id="sample-question">{quiz.question}</p><div className="dialog-actions" role="group" aria-labelledby="sample-question">{quiz.options.map((label, index) => <button className="secondary-button" key={label} disabled={busy || Boolean(result)} onClick={() => void answer(index)}>{label}</button>)}</div></>}
    {result && <><p role="status">{result.correct ? "Correct!" : result.explanation}</p><button className="text-action" onClick={() => { setPracticeOnly(true); setResult(null); }}>Try again</button></>}
  </section>;
}
