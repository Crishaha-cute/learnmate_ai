import { Link } from "react-router-dom";
import { CheckCheck, Flame } from "lucide-react";
import { useWorkspace } from "../hooks/useWorkspace";
import { studyStreak } from "../services/workspace";
import { DailyTasks, CoinBalance } from "../components/DailyTasks";

export function ProgressPage() {
  const { workspace } = useWorkspace();
  return <div className="page feature-page"><div className="page-heading"><div><h1>Progress</h1></div><CoinBalance /></div><div className="stat-grid"><article><span className="stat-icon target"><CheckCheck aria-hidden="true" /></span><div><strong>{workspace.sessions.length}</strong><small>Reviews</small></div></article><article><span className="stat-icon fire"><Flame aria-hidden="true" /></span><div><strong>{studyStreak(workspace)} days</strong><small>Study streak</small></div></article></div><DailyTasks /><section className="study-result"><h2>Study history</h2>{workspace.sessions.length ? <ul className="activity-list">{workspace.sessions.slice(0, 50).map(session => <li key={session.id}><strong>{session.title}</strong><time dateTime={session.completedAt}>{new Date(session.completedAt).toLocaleString()}</time></li>)}</ul> : <p>No reviews yet. <Link className="text-action" to="/flashcards">Review cards</Link> or <Link className="text-action" to="/quizzes">set up a quiz</Link>.</p>}</section><p className="storage-note">Reviews saved on this device. Quiz scores and verified XP unavailable.</p></div>;
}
