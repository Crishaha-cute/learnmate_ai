import { Link } from "react-router-dom";
import { useWorkspace } from "../hooks/useWorkspace";
import { studyStreak } from "../services/workspace";
import { DailyTasks, CoinBalance } from "../components/DailyTasks";

export function ProgressPage() {
  const { workspace } = useWorkspace();
  return <div className="page feature-page"><div className="page-heading"><div><p>Your learning journey</p><h1>Learning Progress</h1></div><CoinBalance /></div><div className="stat-grid"><article><div><strong>{workspace.sessions.length}</strong><small>Completed reviews</small></div></article><article><div><strong>{studyStreak(workspace)} days</strong><small>Study streak</small></div></article></div><DailyTasks /><section className="study-result"><h2>Study history</h2>{workspace.sessions.length ? <ul className="activity-list">{workspace.sessions.slice(0, 50).map(session => <li key={session.id}><strong>{session.title}</strong><time dateTime={session.completedAt}>{new Date(session.completedAt).toLocaleString()}</time></li>)}</ul> : <p>No reviews yet. <Link className="text-action" to="/flashcards">Practice your flashcards</Link> to record a review. You can also <Link className="text-action" to="/quizzes">set up a quiz</Link>.</p>}</section><p className="storage-note">Progress reflects reviews you mark complete on this device. Quiz scores and verified XP are not available yet.</p></div>;
}
