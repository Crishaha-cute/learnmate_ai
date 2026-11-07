import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { request } from "../services/api";
interface History { data: { id: string; title: string; completed_at: string | null; score: number | null; total: number | null }[]; meta: { current_page: number; last_page: number } }
export function QuizHistory() {
  const [result, setResult] = useState<History | null>(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    request<History>(`/api/generated-quiz-sessions?page=${page}`, { signal: controller.signal }).then(value => { if (!controller.signal.aborted) { setResult(value); setError(""); } }).catch(err => { if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Could not load quizzes."); });
    return () => controller.abort();
  }, [page, revision]);
  return <section className="quiz-panel quiz-history" aria-label="Your quizzes"><h2>Your quizzes</h2>{error && <p className="form-error" role="alert">{error} <button className="text-action" onClick={() => setRevision(value => value + 1)}>Retry</button></p>}{!result && !error && <p role="status">Loading quizzes…</p>}{result?.data.length ? <ul>{result.data.map(item => <li key={item.id}><Link to={`/quiz/${item.id}`}><strong>{item.title}</strong><span>{item.completed_at ? `${item.score} / ${item.total} · View results` : "Continue quiz"}</span></Link></li>)}</ul> : result && <p className="storage-note">Your generated quizzes will appear here.</p>}{(result?.meta.last_page ?? 1) > 1 && <nav className="library-pagination" aria-label="Quiz pages"><button disabled={page <= 1} className="secondary-button" onClick={() => setPage(value => value - 1)}>Previous</button><span>Page {page}</span><button disabled={page >= (result?.meta.last_page ?? 1)} className="secondary-button" onClick={() => setPage(value => value + 1)}>Next</button></nav>}</section>;
}
