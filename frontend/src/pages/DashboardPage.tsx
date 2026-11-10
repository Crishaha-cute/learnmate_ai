import { Bell, BookOpen, Brain, Bot, CalendarDays, ChevronRight, Coins, FileUp, Flame, Layers3, Medal, Sparkles, Star, Target, TrendingUp, Trophy, Zap } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Modal } from "../components/Modal";
import { AnimatedPet } from "../components/AnimatedPet";
import { PetAccessory } from "../components/PetCosmetics";
import { ContinueLearning } from "../components/ContinueLearning";

import { DailyTasks, CoinBalance } from "../components/DailyTasks";
import { dailyTaskDefinitions } from "../services/dailyTasks";
import { ProgressBar } from "../components/ProgressBar";
import { getPet } from "../data/pets";
import { useDemo } from "../hooks/useDemo";
import { useWorkspace } from "../hooks/useWorkspace";
import "../styles/dashboard.css";

const actions = [
  { to: "/quizzes", label: "Create quiz", icon: Brain, color: "purple" },
  { to: "/documents", label: "Documents", icon: FileUp, color: "blue" },
  { to: "/flashcards", label: "Flashcards", icon: Layers3, color: "amber" },
  { to: "/tutor", label: "Assistant", icon: Bot, color: "green" },
];

function Notifications() {
  const { workspace, rewards } = useWorkspace();
  const remaining = rewards?.tasks.filter(task => !task.completed).length ?? 0;
  return <details className="dashboard-notifications">
    <summary className="icon-button" aria-label="Notifications"><Bell aria-hidden="true" /></summary>
    <section className="notification-panel" aria-label="Notifications"><h2>Notifications</h2>
      {workspace.reminders ? <><p>{!rewards ? "Loading tasks…" : remaining ? remaining + " tasks left." : "Tasks complete. Rewards ready!"}</p><Link className="text-action" to="/progress">View progress</Link></> : <><p>No notifications yet.</p><Link className="text-action" to="/settings">Reminders</Link></>}
    </section>
  </details>;
}

/* Mini week heatmap — last 7 days of activity */
function WeekActivity() {
  const { calendar, calendarLoading } = useWorkspace();
  const today = new Date();
  const dayLabels = ["S", "M", "T", "W", "T", "F", "S"];

  const last7 = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today);
    d.setDate(d.getDate() - (6 - i));
    const dateStr = d.toISOString().slice(0, 10);
    const dayData = calendar?.days.find(day => day.date === dateStr);
    return {
      label: dayLabels[d.getDay()],
      date: dateStr,
      intensity: dayData?.intensity ?? 0,
      activities: dayData?.total_activities ?? 0,
      isToday: i === 6,
    };
  });

  if (calendarLoading && !calendar) {
    return <div className="week-heatmap week-heatmap-loading" aria-label="Loading activity">
      {Array.from({ length: 7 }, (_, i) => <div key={i} className="week-day-col"><span className="week-dot skeleton" /><span className="week-label">—</span></div>)}
    </div>;
  }

  return <div className="week-heatmap" aria-label="Last 7 days activity">
    {last7.map(day => (
      <div key={day.date} className={`week-day-col${day.isToday ? " today" : ""}`} title={`${day.date}: ${day.activities} activities`}>
        <span className={`week-dot intensity-${day.intensity}`} aria-hidden="true" />
        <span className="week-label">{day.label}</span>
      </div>
    ))}
  </div>;
}

/* Greeting that changes based on time of day */
function greetingText(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function DashboardPage() {
  const { profile, pet } = useDemo();
  const { workspace, calendar, rewards } = useWorkspace();
  const { hash } = useLocation();
  const navigate = useNavigate();
  const tasksOpen = hash === "#daily-tasks";
  const firstName = profile.fullName.trim().split(/\s+/)[0] || "Learner";
  const species = getPet(profile.petSpecies).label;
  const completedTasks = rewards?.tasks.filter(task => task.completed).length ?? 0;
  const totalTasks = dailyTaskDefinitions.length;
  const taskPercent = totalTasks ? Math.round((completedTasks / totalTasks) * 100) : 0;
  const date = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(new Date());
  const greeting = greetingText();

  const totalXp = rewards?.total_xp ?? 0;
  const streak = calendar?.current_streak ?? 0;
  const longestStreak = calendar?.longest_streak ?? 0;
  const activeDays = calendar?.total_active_days ?? 0;
  const materialsCount = workspace.materials.length;
  const cardsCount = workspace.cards.length;
  const sessionsCount = workspace.sessions.length;

  return <div className="page dashboard-page">
    {/* ── MOBILE HEADER ── */}
    <header className="mobile-page-header">
      <div>
        <span>{greeting},</span>
        <h1>{firstName}!</h1>
      </div>
      <div className="dashboard-header-actions">
        <CoinBalance />
        <Notifications />
      </div>
    </header>

    {/* ── DESKTOP HEADER ── */}
    <div className="desktop-page-heading">
      <div>
        <p>{date}</p>
        <h1>{greeting}, {firstName}</h1>
      </div>
      <div className="dashboard-header-actions">
        <CoinBalance />
        <Notifications />
      </div>
    </div>

    <section className="dashboard-grid">
      {/* ════════════════════ MAIN COLUMN ════════════════════ */}
      <div className="dashboard-main">

        {/* 1. PET CARD — hero element */}
        <Link className={`active-pet-card pet-theme-${pet?.theme ?? "lavender"}`} to="/pets" aria-label={`View ${profile.petName} on My Pet`}>
          <div className="pet-card-art">
            <AnimatedPet species={profile.petSpecies ?? "dragon"} size="100%" />
            <PetAccessory item={pet?.accessory} />
          </div>
          <div className="pet-card-copy">
            <span>YOUR PET</span>
            <h2>{profile.petName}</h2>
            <p>{species} · Level {profile.level}</p>
            <div className="xp-row">
              <ProgressBar value={profile.xp} label="Pet XP" />
              <strong>{profile.xp} / 100 XP</strong>
            </div>
          </div>
        </Link>

        {/* 2. STATS ROW — 4 key metrics at a glance */}
        <div className="stat-grid stat-grid-4">
          <article>
            <span className="stat-icon fire"><Flame /></span>
            <div>
              <strong>{streak} <small className="stat-unit">Days</small></strong>
              <small>Study streak</small>
            </div>
          </article>
          <article>
            <span className="stat-icon xp"><Zap /></span>
            <div>
              <strong>{totalXp.toLocaleString()}</strong>
              <small>Total XP</small>
            </div>
          </article>
          <button className="daily-tasks-trigger" type="button" aria-haspopup="dialog" aria-expanded={tasksOpen} onClick={() => navigate("#daily-tasks", { replace: true })}>
            <span className="stat-icon target"><Target aria-hidden="true" /></span>
            <span>
              <strong>{completedTasks} / {totalTasks}</strong>
              <small>Daily tasks</small>
            </span>
            {taskPercent === 100 && <span className="task-complete-badge" aria-label="All tasks complete">✓</span>}
          </button>
          <Link className="stat-card-link" to="/progress" aria-label="View study activity">
            <span className="stat-icon calendar"><CalendarDays /></span>
            <div>
              <strong>{activeDays}</strong>
              <small>Active days</small>
            </div>
          </Link>
        </div>

        {/* 3. WEEKLY ACTIVITY — compact 7-day heatmap */}
        <section className="weekly-activity-section">
          <div className="section-heading">
            <h2>This Week</h2>
            <Link to="/progress">View all <ChevronRight aria-hidden="true" /></Link>
          </div>
          <div className="weekly-activity-card">
            <WeekActivity />
            <div className="weekly-summary">
              <span>
                <Flame className="weekly-icon fire" aria-hidden="true" />
                <strong>{streak}</strong> day streak
                {longestStreak > streak && <small className="streak-best"> · Best: {longestStreak}</small>}
              </span>
            </div>
          </div>
        </section>

        {/* 4. CONTINUE LEARNING — in-progress sessions */}
        <ContinueLearning />

        {/* 5. QUICK ACTIONS — 4-column grid */}
        <section>
          <div className="section-heading">
            <h2>Quick actions</h2>
          </div>
          <div className="quick-grid">
            {actions.map(({ to, label, icon: Icon, color }) => (
              <Link key={to} to={to} className={`quick-action-${color}`}>
                <span><Icon /></span>
                {label}
              </Link>
            ))}
          </div>
        </section>
      </div>

      {/* ════════════════════ SIDEBAR COLUMN ════════════════════ */}
      <aside className="dashboard-side">

        {/* 6. DAILY TASKS PROGRESS — inline ring + task list */}
        <section className="daily-progress-card">
          <div className="section-heading">
            <h2>Today's Progress</h2>
          </div>
          <div className="daily-progress-ring-wrap">
            <svg className="daily-ring" viewBox="0 0 80 80" aria-label={`${taskPercent}% daily tasks complete`}>
              <circle className="daily-ring-bg" cx="40" cy="40" r="34" />
              <circle className="daily-ring-fill" cx="40" cy="40" r="34" strokeDasharray={`${taskPercent * 2.136} 213.6`} />
            </svg>
            <div className="daily-ring-label">
              <strong>{taskPercent}%</strong>
              <small>Complete</small>
            </div>
          </div>
          <div className="daily-task-summary">
            {rewards?.tasks.slice(0, 3).map(task => (
              <div key={task.id} className={`daily-task-row${task.completed ? " done" : ""}`}>
                <span className="task-check">{task.completed ? "✓" : "○"}</span>
                <span className="task-title">{task.title}</span>
                <span className="task-coins"><Coins aria-hidden="true" />{task.coins}</span>
              </div>
            ))}
            {(rewards?.tasks.length ?? 0) > 3 && (
              <button className="daily-see-all text-action" type="button" onClick={() => navigate("#daily-tasks", { replace: true })}>
                See all tasks
              </button>
            )}
          </div>
        </section>

        {/* 7. STUDY STATS CARD */}
        <section className="study-stats-card">
          <div className="section-heading">
            <h2>Study Stats</h2>
          </div>
          <div className="study-stat-rows">
            <div className="study-stat-row">
              <span className="study-stat-icon"><BookOpen aria-hidden="true" /></span>
              <div>
                <strong>{materialsCount}</strong>
                <small>Materials</small>
              </div>
            </div>
            <div className="study-stat-row">
              <span className="study-stat-icon"><Layers3 aria-hidden="true" /></span>
              <div>
                <strong>{cardsCount}</strong>
                <small>Flashcards</small>
              </div>
            </div>
            <div className="study-stat-row">
              <span className="study-stat-icon"><Brain aria-hidden="true" /></span>
              <div>
                <strong>{sessionsCount}</strong>
                <small>Reviews</small>
              </div>
            </div>
          </div>
        </section>

        {/* 8. MILESTONES / ACHIEVEMENTS */}
        <section>
          <div className="section-heading">
            <h2>Milestones</h2>
          </div>
          <div className="milestones-list">
            {streak >= 7 && <article className="achievement-card">
              <Trophy aria-hidden="true" />
              <div>
                <strong>Week-long streak!</strong>
                <small>{streak} days of consistent studying</small>
              </div>
            </article>}

            <article className="achievement-card">
              <Medal aria-hidden="true" />
              <div>
                <strong>{sessionsCount ? "First review complete" : "No achievements yet"}</strong>
                <small>{sessionsCount ? sessionsCount + " reviews recorded" : "Finish your first review."}</small>
              </div>
            </article>

            {totalXp >= 100 && <article className="achievement-card">
              <Star aria-hidden="true" />
              <div>
                <strong>XP Collector</strong>
                <small>{totalXp.toLocaleString()} XP earned so far</small>
              </div>
            </article>}

            {materialsCount >= 5 && <article className="achievement-card">
              <Sparkles aria-hidden="true" />
              <div>
                <strong>Knowledge Builder</strong>
                <small>{materialsCount} study materials uploaded</small>
              </div>
            </article>}
          </div>
        </section>

        {/* 9. MOTIVATIONAL TIP */}
        <section className="tip-card">
          <TrendingUp aria-hidden="true" />
          <p>
            {streak === 0
              ? "Start your streak today! Complete one study session to get going."
              : streak < 3
                ? "Great start! Keep studying daily to build momentum."
                : streak < 7
                  ? `${streak} days strong! You're building a great habit.`
                  : `Amazing ${streak}-day streak! Your consistency is paying off!`
            }
          </p>
        </section>
      </aside>
    </section>

    {/* ── DAILY TASKS MODAL ── */}
    {tasksOpen && <Modal title="Daily Tasks" animated onClose={() => navigate({ hash: "" }, { replace: true })}><CoinBalance /><DailyTasks showHeading={false} /></Modal>}
  </div>;
}
