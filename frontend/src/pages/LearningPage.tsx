import { useState } from "react";
import { Brain, Layers3 } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { ContinueLearning } from "../components/ContinueLearning";
import { startCardSet } from "../services/continuation";
import "../styles/learning-session.css";

export function LearningPage() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const startFlashcards = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await startCardSet();
      navigate(`/learning/${response.data.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start learning.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page feature-page learning-page">
      <div className="page-heading">
        <h1>Continue Learning</h1>
        <Link className="text-action" to="/dashboard">
          Home
        </Link>
      </div>
      <ContinueLearning all />
      <section className="learning-start-options" aria-labelledby="new-learning-title">
        <h2 id="new-learning-title">Start learning</h2>
        <div className="dialog-actions">
          <Link className="secondary-button" to="/quizzes">
            <Brain aria-hidden="true" />
            Create quiz
          </Link>
          <button className="secondary-button" disabled={busy} onClick={() => void startFlashcards()}>
            <Layers3 aria-hidden="true" />
            Review flashcards
          </button>
        </div>
        <Link className="text-action" to="/flashcards">
          Manage flashcards
        </Link>
      </section>
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  );
}
