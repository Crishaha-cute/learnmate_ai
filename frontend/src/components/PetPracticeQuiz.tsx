import { useState } from "react";
import { AnimatedPet } from "./AnimatedPet";
import { useDemo } from "../hooks/useDemo";

/** Fixed sample question: no AI, score persistence, or reward claims. */
export function PetPracticeQuiz() {
  const { profile } = useDemo();
  const [answer, setAnswer] = useState<number | null>(null);
  return <section className="pet-preview" aria-labelledby="sample-quiz-heading">
    <h2 id="sample-quiz-heading">Sample quiz</h2>
    <p>Demo only. No XP or coins.</p>
    <AnimatedPet key={answer ?? "question"} species={profile.petSpecies ?? "dragon"} animation={answer === 1 ? "happy" : answer === null ? "studying" : "idle"} size={140} />
    <p id="sample-question">Which activity uses recall?</p>
    <div className="dialog-actions" role="group" aria-labelledby="sample-question">{["Rereading", "Answering from memory", "Highlighting"].map((label, index) => <button className="secondary-button" key={label} disabled={answer !== null} onClick={() => setAnswer(index)}>{label}</button>)}</div>
    {answer !== null && <><p role="status">{answer === 1 ? "Correct!" : "Answering from memory practices recall. Try again!"}</p><button className="text-action" onClick={() => setAnswer(null)}>Try again</button></>}
  </section>;
}
