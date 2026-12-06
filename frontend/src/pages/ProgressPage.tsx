import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Activity, Award, BookOpen, CheckCheck, ChevronRight, Clock3, Flame, PawPrint, Target, Trophy, Zap } from "lucide-react";
import { AnimatedPet } from "../components/AnimatedPet";
import { CoinBalance } from "../components/DailyTasks";
import { ProgressBar } from "../components/ProgressBar";
import { StudyActivityHeatmap } from "../components/StudyActivityHeatmap";
import { useDemo } from "../hooks/useDemo";
import { useWorkspace } from "../hooks/useWorkspace";
import type { StudySession } from "../types/workspace";
import "../styles/progress.css";

type Period = 7 | 30 | 90;
const DAY = 24 * 60 * 60 * 1000;
const dayStart = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const daysAgo = (date: Date, amount: number) => { const result = dayStart(date); result.setDate(result.getDate() - amount); return result; };
const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const validDate = (session: StudySession) => {
  const date = new Date(session.completedAt);
  return Number.isNaN(date.getTime()) ? null : date;
};
const datesFor = (count: number, now = new Date()) => Array.from({ length: count }, (_, index) => {
  const date = dayStart(now);
  date.setDate(date.getDate() - (count - index - 1));
  return date;
});
const periodLabel = (period: Period) => `Last ${period} days`;
const formatStudyTime = (seconds?: number): string => {
  if (seconds === undefined) return "—";
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hours}h ${remMins}m` : `${hours}h`;
};
const achievementIcons: Record<string, typeof CheckCheck> = {
  first_review: CheckCheck,
  review_explorer: Award,
  first_quiz: Target,
  steady_learner: Flame,
  xp_collector: Zap,
  knowledge_builder: BookOpen,
};

export function ProgressPage() {
  const { workspace, calendar, rewards } = useWorkspace();
  const { profile, pet, isPetLoading, petLoadError, refreshPet } = useDemo();
  const [period, setPeriod] = useState<Period>(7);
  const [historyFilter, setHistoryFilter] = useState<Period | "all">("all");
  const now = useMemo(() => new Date(), []);
  const validSessions = useMemo(() => workspace.sessions.filter(session => validDate(session)), [workspace.sessions]);
  const streaks = { current: calendar?.current_streak ?? 0, longest: calendar?.longest_streak ?? 0 };
  const trendDates: Array<{ key: string; label: string; start?: Date; end?: Date }> = useMemo(() => {
    if (period === 7) return datesFor(7, now).map(date => ({ key: dateKey(date), label: new Intl.DateTimeFormat(undefined, { weekday: "short" }).format(date) }));
    const buckets = period === 30 ? 5 : 13;
    return Array.from({ length: buckets }, (_, index) => {
      const startOffset = Math.floor(index * period / buckets);
      const endOffset = Math.max(startOffset, Math.floor((index + 1) * period / buckets) - 1);
      const start = dayStart(now); start.setDate(start.getDate() - (period - 1 - startOffset));
      const end = dayStart(now); end.setDate(end.getDate() - (period - 1 - endOffset));
      return { key: dateKey(start), label: period === 30 ? new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(start) : `W${index + 1}`, start, end };
    });
  }, [period, now]);
  const calendarByDate = useMemo(
    () => new Map((calendar?.days ?? []).map(day => [day.date, day.total_activities])),
    [calendar]
  );
  const trend = trendDates.map(bucket => {
    if (calendar?.days) {
      if ("start" in bucket && bucket.start && bucket.end) {
        const startKey = dateKey(bucket.start);
        const endKey = dateKey(bucket.end);
        const count = calendar.days.reduce(
          (sum, day) => (day.date >= startKey && day.date <= endKey ? sum + day.total_activities : sum),
          0
        );
        return { ...bucket, count };
      }
      return { ...bucket, count: calendarByDate.get(bucket.key) ?? 0 };
    }
    return { ...bucket, count: validSessions.filter(session => {
      const date = validDate(session)!;
      if ("start" in bucket && bucket.start && bucket.end) return date >= bucket.start && date < new Date(bucket.end.getTime() + DAY);
      return dateKey(date) === bucket.key;
    }).length };
  });
  const maxTrend = Math.max(1, ...trend.map(item => item.count));
  const periodStart = dayStart(now); periodStart.setDate(periodStart.getDate() - (period - 1));
  const periodStartKey = dateKey(periodStart);
  const periodSessions = validSessions.filter(session => validDate(session)! >= periodStart);
  const periodActivityCount = calendar?.days
    ? calendar.days.reduce((sum, day) => (day.date >= periodStartKey ? sum + day.total_activities : sum), 0)
    : periodSessions.length;
  const hasActivity = calendar?.days
    ? calendar.days.some(day => day.total_activities > 0) || validSessions.length > 0
    : validSessions.length > 0;
  const recentHistory = validSessions.filter(session => historyFilter === "all" || validDate(session)! >= daysAgo(now, historyFilter - 1));
  const orderedHistory = [...recentHistory].sort((a, b) => validDate(b)!.getTime() - validDate(a)!.getTime());
  const petXp = pet?.xp ?? null;
  const petLevel = pet?.level ?? null;
  const petProgress = petXp === null ? 0 : Math.max(0, Math.min(100, petXp));
  const firstReview = [...validSessions].sort((a, b) => validDate(a)!.getTime() - validDate(b)!.getTime())[0];
  const fallbackBadges = [
    { title: "First review", description: "Complete your first study review.", progress: Math.min(validSessions.length, 1), goal: 1, unlocked: validSessions.length >= 1, date: firstReview ? validDate(firstReview) : null, icon: CheckCheck },
    { title: "Review explorer", description: "Complete 10 study reviews.", progress: Math.min(validSessions.length, 10), goal: 10, unlocked: validSessions.length >= 10, date: validSessions.length >= 10 ? validDate([...validSessions].sort((a, b) => validDate(a)!.getTime() - validDate(b)!.getTime())[9]) : null, icon: Award },
    { title: "Steady learner", description: "Build a 7-day study streak.", progress: Math.min(streaks.longest, 7), goal: 7, unlocked: streaks.longest >= 7, date: calendar?.seven_day_streak_date ? new Date(`${calendar.seven_day_streak_date}T12:00:00`) : null, icon: Flame },
  ];
  const badges = calendar?.achievements?.length
    ? calendar.achievements.map(item => ({
        title: item.title,
        description: item.description,
        progress: item.progress,
        goal: item.goal,
        unlocked: item.unlocked,
        date: item.unlocked_at ? new Date(item.unlocked_at) : null,
        icon: achievementIcons[item.key] ?? Award,
      }))
    : fallbackBadges;

  return <div className="page feature-page progress-page">
    <header className="progress-header"><div><span className="progress-eyebrow">YOUR LEARNING JOURNEY</span><h1>Progress</h1><p>Your reviews, streaks, and milestones.</p></div><CoinBalance /></header>

    <section className="progress-pet-card" aria-labelledby="progress-pet-title">
      <div className="progress-pet-art">{profile.petSpecies && <AnimatedPet species={profile.petSpecies} size={104} animation="happy" />}</div>
      <div className="progress-pet-copy"><span className="progress-eyebrow">YOUR STUDY COMPANION</span><h2 id="progress-pet-title">{pet?.name ?? "Your pet"}</h2>
        {isPetLoading ? <p role="status">Loading pet…</p> : petLoadError ? <p className="progress-inline-error" role="alert">{petLoadError} <button className="text-action" onClick={() => void refreshPet()}>Retry</button></p> : pet ? <><p>{pet.species} · Level {petLevel}</p><div className="progress-pet-xp"><ProgressBar value={petProgress} label="Pet XP to next level" /><strong>{petXp} / 100 XP</strong></div><small>Pet XP · Earned through learning</small></> : <p>Choose a pet.</p>}
      </div><Link className="progress-pet-link" to="/pets" aria-label="Open My Pet"><ChevronRight aria-hidden="true" /></Link>
    </section>

    <section className="progress-stats" aria-label="Learning statistics">
      <article className="progress-stat"><span className="progress-stat-icon violet"><Zap aria-hidden="true" /></span><div><strong>{rewards?.total_xp ?? "—"}</strong><small>Learning XP</small></div></article>
      <article className="progress-stat"><span className="progress-stat-icon coral"><Flame aria-hidden="true" /></span><div><strong>{calendar ? streaks.current : "—"}</strong><small>Study streak</small><span>Longest: {calendar ? streaks.longest : "—"} days</span></div></article>
      <article className="progress-stat"><span className="progress-stat-icon blue"><Target aria-hidden="true" /></span><div><strong>{calendar ? calendar.days.reduce((sum, day) => sum + day.quizzes, 0) : "—"}</strong><small>Quizzes completed</small><span>Past year</span></div></article>
      <article className="progress-stat"><span className="progress-stat-icon green"><Clock3 aria-hidden="true" /></span><div><strong>{formatStudyTime(calendar?.total_study_seconds)}</strong><small>Study time</small></div></article>
    </section>

    <section className="progress-panel progress-activity" aria-labelledby="activity-title">
      <div className="progress-panel-heading"><div><span className="progress-eyebrow">CONSISTENCY</span><h2 id="activity-title">Learning activity</h2><p>Completed quizzes, reviews, and study sessions.</p></div><label className="progress-period"> <span className="sr-only">Activity range</span><select value={period} onChange={event => setPeriod(Number(event.target.value) as Period)}><option value={7}>7 days</option><option value={30}>30 days</option><option value={90}>90 days</option></select></label></div>
      {hasActivity ? <><div className="progress-chart" role="img" aria-label={`${periodLabel(period)} learning activity: ${trend.map(item => `${item.label} ${item.count}`).join(", ")}`} style={{ gridTemplateColumns: `repeat(${trend.length}, minmax(0, 1fr))` }}>
        {trend.map(item => <div className="progress-chart-column" key={item.key}><span className="progress-chart-value">{item.count || ""}</span><div className="progress-chart-track"><span style={{ height: `${Math.max(item.count ? 8 : 2, item.count / maxTrend * 100)}%` }} /></div><small>{item.label}</small></div>)}
      </div><div className="progress-chart-legend"><span><i /> Activities</span><strong>{periodActivityCount} {periodActivityCount === 1 ? "activity" : "activities"}</strong></div></> : <div className="progress-empty"><Activity aria-hidden="true" /><p>No study activity has been recorded yet.</p><Link to="/flashcards">Review flashcards <ChevronRight aria-hidden="true" /></Link></div>}
    </section>

    <StudyActivityHeatmap />

    <section className="progress-panel progress-achievements" aria-labelledby="achievement-title"><div className="progress-panel-heading"><div><span className="progress-eyebrow">MILESTONES</span><h2 id="achievement-title">Achievements</h2></div><Trophy aria-hidden="true" /></div><div className="progress-badge-grid">{badges.map(({ title, description, progress, goal, unlocked, date, icon: Icon }) => <article className={`progress-badge${unlocked ? " is-unlocked" : ""}`} key={title}><span className="progress-badge-icon"><Icon aria-hidden="true" /></span><div className="progress-badge-copy"><strong>{title}</strong><p>{description}</p><ProgressBar value={progress / goal * 100} label={`${title} progress`} /><small>{unlocked ? `Unlocked${date ? ` · ${new Date(date).toLocaleDateString()}` : ""}` : `${progress} / ${goal}`}</small></div></article>)}</div></section>

    <section className="progress-panel progress-history" aria-labelledby="history-title"><div className="progress-panel-heading"><div><span className="progress-eyebrow">HISTORY</span><h2 id="history-title">Review history</h2><p>Saved reviews.</p></div><label className="progress-period"><span className="sr-only">History range</span><select value={historyFilter} onChange={event => setHistoryFilter(event.target.value === "all" ? "all" : Number(event.target.value) as Period)}><option value="all">All time</option><option value={7}>7 days</option><option value={30}>30 days</option><option value={90}>90 days</option></select></label></div>
      {orderedHistory.length ? <ul className="progress-history-list">{orderedHistory.slice(0, 50).map(session => <li key={session.id}><span className="progress-history-icon"><CheckCheck aria-hidden="true" /></span><div><strong>{session.title}</strong><small>Study review</small></div><time dateTime={session.completedAt}>{validDate(session)!.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</time></li>)}</ul> : <div className="progress-empty"><PawPrint aria-hidden="true" /><p>{validSessions.length ? "No reviews in this date range." : "Your completed study reviews will show up here."}</p><Link to="/flashcards">Go to flashcards <ChevronRight aria-hidden="true" /></Link></div>}
    </section>

    <aside className="progress-data-note"><span><Activity aria-hidden="true" /></span><p>Earlier device-only reviews stay local. Subject mastery isn’t tracked yet.</p></aside>
  </div>;
}
