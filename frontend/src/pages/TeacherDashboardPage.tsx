import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileUp,
  FolderPlus,
  GraduationCap,
  RefreshCw,
  UserPlus,
  Users,
} from "lucide-react";
import { Link } from "react-router-dom";
import { DonutChart, SimpleBarChart, TrendLineChart } from "../components/AnalyticsCharts";
import { NotificationBell } from "../components/NotificationBell";
import { useAuth } from "../hooks/useAuth";
import { apiUrl } from "../services/api";
import { getTeacherDashboard } from "../services/teacherDashboard";
import type { TeacherActivityItem, TeacherDashboardPayload } from "../types/teacherDashboard";

function formatDueDate(iso: string | null): string {
  if (!iso) return "No due date";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Invalid date";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatActivityTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function activityIcon(type: TeacherActivityItem["type"]) {
  switch (type) {
    case "enrollment":
      return <UserPlus className="w-4 h-4 text-violet-600" aria-hidden="true" />;
    case "material":
      return <BookOpen className="w-4 h-4 text-blue-600" aria-hidden="true" />;
    case "submission":
      return <FileUp className="w-4 h-4 text-amber-600" aria-hidden="true" />;
    case "assessment":
      return <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />;
  }
}

export function TeacherDashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<TeacherDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadDashboard = useCallback(async (background = false) => {
    if (background) setRefreshing(true);
    else setLoading(true);
    try {
      const payload = await getTeacherDashboard();
      setData(payload);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load teacher dashboard.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard(false);
    const onVisible = () => {
      if (document.visibilityState === "visible") void loadDashboard(true);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [loadDashboard]);

  const teacherName =
    data?.teacher.display_name?.trim() ||
    data?.teacher.name ||
    user?.display_name?.trim() ||
    user?.name ||
    "Teacher";
  const title = data?.teacher.professional_title;
  const avatarPath = data?.teacher.avatar_url ?? user?.avatar_url ?? null;
  const avatarSrc = avatarPath ? `${apiUrl}${avatarPath}` : null;
  const stats = data?.stats;

  return (
    <div className="page">
      <div className="page-heading">
        <div className="flex items-center gap-3 min-w-0">
          {avatarSrc && (
            <img
              src={avatarSrc}
              alt={`${teacherName} avatar`}
              className="w-12 h-12 rounded-full object-cover border-2 border-violet-200 shrink-0"
            />
          )}
          <div className="min-w-0">
            <p>{title || "Teacher Portal"}</p>
            <h1>Welcome, {teacherName}</h1>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <NotificationBell />
          <button
            type="button"
            className="secondary-button"
            disabled={loading || refreshing}
            onClick={() => void loadDashboard(true)}
            aria-label="Refresh dashboard"
          >
            <RefreshCw className={refreshing ? "animate-spin" : ""} aria-hidden="true" />
            <span>{refreshing ? "Refreshing..." : "Refresh"}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="notice flex items-center justify-between gap-3" role="alert">
          <div className="flex items-center gap-2">
            <AlertCircle aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button type="button" className="secondary-button" onClick={() => void loadDashboard(false)}>
            Retry
          </button>
        </div>
      )}

      {/* Overview Cards */}
      <section className="stat-grid lg:grid-cols-4" aria-label="Teacher overview statistics">
        <article>
          <span className="stat-icon target" aria-hidden="true"><GraduationCap /></span>
          <div>
            <strong>{loading ? "…" : (stats?.total_classrooms ?? 0)}</strong>
            <small>Total Classrooms</small>
          </div>
        </article>
        <article>
          <span className="stat-icon target" aria-hidden="true"><Users /></span>
          <div>
            <strong>{loading ? "…" : (stats?.total_students ?? 0)}</strong>
            <small>Total Students</small>
          </div>
        </article>
        <article>
          <span className="stat-icon target" aria-hidden="true"><BookOpen /></span>
          <div>
            <strong>{loading ? "…" : (stats?.active_assignments ?? 0)}</strong>
            <small>Active Assignments</small>
          </div>
        </article>
        <article>
          <span className="stat-icon fire" aria-hidden="true"><ClipboardCheck /></span>
          <div>
            <strong>{loading ? "…" : (stats?.pending_submissions ?? 0)}</strong>
            <small>Pending Submissions</small>
          </div>
        </article>
      </section>

      {/* Quick Actions */}
      <section className="mt-6" aria-label="Quick actions">
        <div className="section-heading">
          <h2>Quick Actions</h2>
        </div>
        <div className="quick-grid" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
          <Link to="/teacher/classrooms?create=1">
            <span><FolderPlus aria-hidden="true" /></span>
            Create Classroom
          </Link>
          <Link to="/teacher/classrooms">
            <span><FileUp aria-hidden="true" /></span>
            Upload Material
          </Link>
          <Link to="/teacher/performance">
            <span><Users aria-hidden="true" /></span>
            View Students
          </Link>
        </div>
      </section>

      {/* Visual Analytics */}
      <section className="grid gap-4 lg:grid-cols-3 mt-6" aria-label="Dashboard analytics charts">
        <article className="study-result mt-0">
          <div className="section-heading">
            <h2>Performance Trend</h2>
            <Link to="/teacher/performance">Details</Link>
          </div>
          {loading ? (
            <div className="h-56 rounded-xl bg-violet-50 animate-pulse" />
          ) : (
            <TrendLineChart
              data={data?.analytics?.performance_trend ?? []}
              emptyText="No completed quiz scores yet."
            />
          )}
        </article>

        <article className="study-result mt-0">
          <div className="section-heading">
            <h2>Quiz Completion</h2>
          </div>
          {loading ? (
            <div className="h-56 rounded-xl bg-violet-50 animate-pulse" />
          ) : (
            <DonutChart
              data={data?.analytics?.completion_status ?? []}
              emptyText="No quiz activity recorded yet."
            />
          )}
        </article>

        <article className="study-result mt-0">
          <div className="section-heading">
            <h2>Classroom Comparison</h2>
          </div>
          {loading ? (
            <div className="h-56 rounded-xl bg-violet-50 animate-pulse" />
          ) : (
            <SimpleBarChart
              data={data?.analytics?.classroom_comparison ?? []}
              xKey="classroom_name"
              unit="%"
              domain={[0, 100]}
              bars={[
                { key: "average_score", name: "Avg Score (%)", color: "#6d3ceb" },
                { key: "completion_rate", name: "Completion (%)", color: "#34d399" },
              ]}
              emptyText="Create a classroom and assign quizzes to compare performance."
            />
          )}
        </article>
      </section>

      {/* Main Dashboard Sections */}
      <div className="dashboard-grid mt-6">
        <div className="dashboard-main">
          {/* My Classrooms */}
          <section className="study-result mt-0" aria-label="My Classrooms">
            <div className="section-heading">
              <h2>My Classrooms</h2>
              <Link to="/teacher/classrooms?create=1">+ Create Classroom</Link>
            </div>

            {loading ? (
              <div className="space-y-3" aria-hidden="true">
                <div className="h-16 rounded-xl bg-violet-50 animate-pulse" />
                <div className="h-16 rounded-xl bg-violet-50 animate-pulse" />
              </div>
            ) : data && data.classrooms.length > 0 ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {data.classrooms.map((classroom) => (
                  <article
                    key={classroom.id}
                    className="p-4 rounded-xl border border-violet-100 bg-white flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="m-0 text-base font-bold text-slate-900">{classroom.name}</h3>
                        <span className="px-2 py-0.5 rounded-md bg-violet-50 text-violet-700 text-xs font-mono font-semibold">
                          {classroom.join_code}
                        </span>
                      </div>
                      <p className="m-0 mt-1 text-xs text-slate-500">
                        {[classroom.subject, classroom.section].filter(Boolean).join(" · ") || "General"}
                      </p>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                      <span className="text-slate-600 font-medium">
                        {classroom.students_count} {classroom.students_count === 1 ? "student" : "students"}
                      </span>
                      <Link to={`/teacher/classrooms/${classroom.id}`} className="text-violet-700 font-semibold hover:underline">
                        View Classroom
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="empty-state py-8">
                <GraduationCap aria-hidden="true" />
                <h3>No classrooms yet</h3>
                <p className="text-sm text-slate-500 mb-3">Create your first classroom to invite students and share materials.</p>
                <Link to="/teacher/classrooms?create=1" className="primary-button compact">
                  <FolderPlus aria-hidden="true" />
                  <span>Create Classroom</span>
                </Link>
              </div>
            )}
          </section>

          {/* Upcoming Deadlines */}
          <section className="study-result mt-0" aria-label="Upcoming Deadlines">
            <div className="section-heading">
              <h2>Upcoming Deadlines</h2>
              <Link to="/teacher/classrooms">Classrooms</Link>
            </div>

            {loading ? (
              <div className="space-y-3" aria-hidden="true">
                <div className="h-14 rounded-xl bg-violet-50 animate-pulse" />
                <div className="h-14 rounded-xl bg-violet-50 animate-pulse" />
              </div>
            ) : data && data.upcoming_deadlines.length > 0 ? (
              <ul className="activity-list">
                {data.upcoming_deadlines.map((item) => (
                  <li key={item.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className="text-sm text-slate-900">{item.title}</strong>
                        {item.is_overdue ? (
                          <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-700">
                            Overdue
                          </span>
                        ) : item.is_due_soon ? (
                          <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
                            Due soon
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-violet-100 text-violet-700">
                            Upcoming
                          </span>
                        )}
                      </div>
                      <small className="text-xs text-slate-500 block mt-0.5">
                        {item.classroom_name} · Due {formatDueDate(item.due_at)}
                      </small>
                    </div>
                    <div className="text-xs text-slate-600 font-medium shrink-0">
                      {item.submissions_count}/{item.students_count} submitted
                      {item.pending_submissions_count > 0 && (
                        <span className="ml-2 text-amber-700 font-semibold">
                          ({item.pending_submissions_count} pending)
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="empty-state py-8">
                <CalendarClock aria-hidden="true" />
                <h3>No upcoming deadlines</h3>
                <p className="text-sm text-slate-500">Active assignments with due dates will appear here.</p>
              </div>
            )}
          </section>
        </div>

        {/* Recent Activity Sidebar */}
        <div className="dashboard-side">
          <section className="study-result mt-0" aria-label="Recent Activity">
            <div className="section-heading">
              <h2>Recent Activity</h2>
              <Activity className="w-4 h-4 text-violet-600" aria-hidden="true" />
            </div>

            {loading ? (
              <div className="space-y-3" aria-hidden="true">
                <div className="h-12 rounded-xl bg-violet-50 animate-pulse" />
                <div className="h-12 rounded-xl bg-violet-50 animate-pulse" />
                <div className="h-12 rounded-xl bg-violet-50 animate-pulse" />
              </div>
            ) : data && data.recent_activity.length > 0 ? (
              <ul className="activity-list">
                {data.recent_activity.map((item) => (
                  <li key={item.id} className="flex items-start gap-2.5">
                    <span className="mt-0.5 shrink-0">{activityIcon(item.type)}</span>
                    <div className="min-w-0 flex-1">
                      <p className="m-0 text-sm text-slate-800 leading-snug">{item.description}</p>
                      <time className="text-xs text-slate-500 flex items-center gap-1 mt-1" dateTime={item.occurred_at}>
                        <Clock className="w-3 h-3" aria-hidden="true" />
                        <span>{formatActivityTime(item.occurred_at)}</span>
                        {item.classroom_name && <span>· {item.classroom_name}</span>}
                      </time>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="empty-state py-8">
                <Activity aria-hidden="true" />
                <h3>No recent activity</h3>
                <p className="text-sm text-slate-500">
                  Student enrollments, material uploads, submissions, and completed assessments will appear here.
                </p>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
