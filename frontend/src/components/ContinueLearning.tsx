import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Brain, Layers3, Play } from "lucide-react";
import { Link } from "react-router-dom";
import { listContinuingActivities } from "../services/continuation";
import { ProgressBar } from "./ProgressBar";
import type { ActivityList, ContinuingActivity } from "../types/continuation";
import "../styles/continue-learning.css";

function LearningCard({ activity }: { activity: ContinuingActivity }) {
  const Icon = activity.type === "quiz" ? Brain : Layers3;
  const date = new Date(activity.last_accessed_at);
  return <Link className="continue-card" to={activity.resume_url} aria-label={`Continue ${activity.title}, ${activity.progress_percent}% complete`}>
    <span className="continue-icon"><Icon aria-hidden="true" /></span>
    <div className="continue-copy"><h3 title={activity.title}>{activity.title}</h3><p>{activity.type === "quiz" ? "Practice quiz" : "Flashcards"} <span aria-hidden="true">·</span> {activity.completed} of {activity.total} {activity.type === "quiz" ? "questions" : "cards"}</p>
      <ProgressBar value={activity.progress_percent} label={`${activity.title} completion`} />
      <div className="continue-meta"><time dateTime={activity.last_accessed_at} title={date.toLocaleString()}>Last opened {date.toLocaleDateString(undefined, { month: "short", day: "numeric" })}</time><span>{activity.progress_percent}%</span></div>
    </div>
    <span className="continue-action">Continue <ArrowRight aria-hidden="true" /></span>
  </Link>;
}

export function ContinueLearning({ all = false }: { all?: boolean }) {
  const [result, setResult] = useState<ActivityList | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const retry = useCallback(() => setRevision(value => value + 1), []);
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true); setError("");
      listContinuingActivities(all ? 20 : 2, page, controller.signal)
        .then(value => { if (!controller.signal.aborted) { if (page > value.meta.last_page) setPage(value.meta.last_page); else setResult(value); } })
        .catch(err => { if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Could not load your sessions."); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 0);
    const visible = () => { if (document.visibilityState === "visible") retry(); };
    window.addEventListener("learnmate:activity-updated", retry);
    document.addEventListener("visibilitychange", visible);
    return () => { controller.abort(); window.clearTimeout(timer); window.removeEventListener("learnmate:activity-updated", retry); document.removeEventListener("visibilitychange", visible); };
  }, [all, page, revision, retry]);

  return <section className="continue-learning" aria-label="Continue learning" aria-busy={loading}>
    {!all && <div className="section-heading"><h2>Continue Learning</h2><Link to="/learning">View all</Link></div>}
    <div className="continue-content">
      {loading ? <div className="continue-skeleton" role="status" aria-label="Loading learning sessions">{Array.from({ length: result?.data.length || 1 }, (_, item) => <div className="continue-skeleton-card" key={item}><i /><div><i /><i /><i /></div></div>)}</div>
        : error ? <div className="continue-feedback" role="alert"><p>{error}</p><button className="text-action" onClick={retry}>Retry</button></div>
          : result?.data.length ? <div className="continue-list">{result.data.map(activity => <LearningCard key={activity.id} activity={activity} />)}</div>
            : <div className="continue-empty"><span className="continue-icon"><Play aria-hidden="true" /></span><div><h3>Ready to learn?</h3><p>Start a quiz or review flashcards.</p></div><Link className="continue-start" to={all ? "/flashcards" : "/learning"}>Start learning <ArrowRight aria-hidden="true" /></Link></div>}
    </div>
    {all && !loading && !error && (result?.meta.last_page ?? 1) > 1 && <nav className="library-pagination" aria-label="Learning session pages"><button className="secondary-button" disabled={page <= 1} onClick={() => setPage(value => value - 1)}>Previous</button><span>Page {page} of {result?.meta.last_page}</span><button className="secondary-button" disabled={page >= (result?.meta.last_page ?? 1)} onClick={() => setPage(value => value + 1)}>Next</button></nav>}
  </section>;
}
