import { Bell, BookOpen, FileUp, Bot, Brain, ChevronRight, Flame, Layers3, Medal, Target } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Modal } from "../components/Modal";
import { AnimatedPet } from "../components/AnimatedPet";

import { DailyTasks, CoinBalance } from "../components/DailyTasks";
import { dailyTaskDefinitions, getDailyTasks } from "../services/dailyTasks";
import { ProgressBar } from "../components/ProgressBar";
import { getPet } from "../data/pets";
import { useDemo } from "../hooks/useDemo";
import { useWorkspace } from "../hooks/useWorkspace";
import { studyStreak } from "../services/workspace";
import "../styles/dashboard.css";

const actions = [{ to: "/quizzes", label: "Create quiz", icon: Brain }, { to: "/quizzes#documents", label: "Documents", icon: FileUp }, { to: "/flashcards", label: "Flashcards", icon: Layers3 }, { to: "/tutor", label: "Assistant", icon: Bot }];

function Notifications() {
  const { workspace } = useWorkspace();
  const remaining = getDailyTasks(workspace).filter(task => !task.completed).length;
  return <details className="dashboard-notifications">
    <summary className="icon-button" aria-label="Notifications"><Bell aria-hidden="true" /></summary>
    <section className="notification-panel" aria-label="Notifications"><h2>Notifications</h2>
      {workspace.reminders ? <><p>{remaining ? remaining + " daily tasks remaining." : "All daily tasks are complete. Claim your available rewards!"}</p><Link className="text-action" to="/progress">View progress</Link></> : <><p>No notifications yet.</p><Link className="text-action" to="/settings">Manage reminders</Link></>}
    </section>
  </details>;
}

export function DashboardPage() {
  const { profile } = useDemo();
  const { workspace, libraryLoading, libraryError, refreshMaterials } = useWorkspace();
  const { hash } = useLocation();
  const navigate = useNavigate();
  const tasksOpen = hash === "#daily-tasks";
  const firstName = profile.fullName.trim().split(/\s+/)[0] || "Learner";
  const species = getPet(profile.petSpecies).label;
  const completedTasks = getDailyTasks(workspace).filter(task => task.completed).length;
  const date = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(new Date());
  const recent = workspace.materials.slice(0, 3);
  return <div className="page dashboard-page">
    <header className="mobile-page-header"><div><span>Welcome,</span><h1>{firstName}!</h1></div><div className="dashboard-header-actions"><CoinBalance /><Notifications /></div></header>
    <div className="desktop-page-heading"><div><p>{date}</p><h1>Welcome, {firstName}</h1></div><div className="dashboard-header-actions"><CoinBalance /><Notifications /></div></div>
    <section className="dashboard-grid"><div className="dashboard-main">
      <Link className="active-pet-card" to="/pets" aria-label={`View ${profile.petName} on My Pet`}><div className="pet-card-art"><AnimatedPet species={profile.petSpecies ?? "dragon"} size="100%" /></div><div className="pet-card-copy"><span>YOUR STUDY BUDDY</span><h2>{profile.petName}</h2><p>{species} · Level {profile.level}</p><div className="xp-row"><ProgressBar value={profile.xp} label="Pet XP" /><strong>{profile.xp} / 100 XP</strong></div></div></Link>
      <div className="stat-grid"><article><span className="stat-icon fire"><Flame /></span><div><strong>{studyStreak(workspace)} Days</strong><small>Study streak</small></div></article><button className="daily-tasks-trigger" type="button" aria-haspopup="dialog" aria-expanded={tasksOpen} onClick={() => navigate("#daily-tasks", { replace: true })}><span className="stat-icon target"><Target aria-hidden="true" /></span><span><strong>{completedTasks} / {dailyTaskDefinitions.length}</strong><small>Daily tasks</small></span></button></div>
      <section><div className="section-heading"><h2>Quick Actions</h2></div><div className="quick-grid">{actions.map(({ to, label, icon: Icon }) => <Link key={to} to={to}><span><Icon /></span>{label}</Link>)}</div></section>
      <section><div className="section-heading"><h2>Your quiz documents</h2><Link to="/quizzes#documents">View all</Link></div>{libraryLoading ? <p role="status">Loading your library...</p> : libraryError ? <p className="form-error" role="alert">{libraryError} <button className="text-action" onClick={() => void refreshMaterials()}>Retry</button></p> : recent.length ? <div className="lesson-list">{recent.map(material => <Link to={`/quizzes?document=${encodeURIComponent(material.id.replace(/^material:/, ""))}`} key={material.id}><span className="folder-icon purple"><BookOpen /></span><div><strong>{material.title}</strong><small>{material.kind}</small></div><ChevronRight /></Link>)}</div> : <article className="challenge-card"><BookOpen /><h3>Bring your first lesson</h3><p>Upload a document and choose the quiz format that works for you.</p><Link to="/quizzes">Set up a quiz</Link></article>}</section>
    </div><aside className="dashboard-side">
      <section><div className="section-heading"><h2>Recent Achievements</h2></div><article className="achievement-card"><Medal /><div><strong>{workspace.sessions.length ? "First review complete" : "No achievements yet"}</strong><small>{workspace.sessions.length ? workspace.sessions.length + " reviews recorded" : "Complete a review to reach your first milestone."}</small></div></article></section>
    </aside></section>
    {tasksOpen && <Modal title="Daily Tasks" animated onClose={() => navigate({ hash: "" }, { replace: true })}><CoinBalance /><DailyTasks showHeading={false} /></Modal>}
  </div>;
}
