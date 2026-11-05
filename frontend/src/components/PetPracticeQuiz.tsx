import { useState } from "react";
import { AnimatedPet } from "./AnimatedPet";
import { useDemo } from "../hooks/useDemo";

/** Fixed sample question: no AI, score persistence, or reward claims. */
export function PetPracticeQuiz() {
  const { profile } = useDemo();
  const [answer, setAnswer] = useState<number | null>(null);
  return <section className="pet-preview" aria-labelledby="sample-quiz-heading">
    <h2 id="sample-quiz-heading">Sample practice quiz</h2>
    <p>A fixed demo question to try your companion’s reaction. No XP or coins are awarded.</p>
    <AnimatedPet key={answer ?? "question"} species={profile.petSpecies ?? "dragon"} animation={answer === 1 ? "happy" : answer === null ? "studying" : "idle"} size={140} />
    <p id="sample-question">Which study technique practices recalling information from memory?</p>
    <div className="dialog-actions" role="group" aria-labelledby="sample-question">{["Rereading the same paragraph", "Answering a question before checking your notes", "Highlighting every sentence"].map((label, index) => <button className="secondary-button" key={label} disabled={answer !== null} onClick={() => setAnswer(index)}>{label}</button>)}</div>
    {answer !== null && <><p role="status">{answer === 1 ? "Correct! Your companion is celebrating." : "Recalling an answer before checking your notes practices retrieval. Mistakes are part of learning; your companion stays safe."}</p><button className="text-action" onClick={() => setAnswer(null)}>Try again</button></>}
  </section>;
}
