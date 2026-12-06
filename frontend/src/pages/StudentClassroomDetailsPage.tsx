import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  CalendarClock,
  ClipboardList,
  Crown,
  LogOut,
  Medal,
  Trophy,
  Users,
} from "lucide-react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { AssignedQuizzesSection } from "../components/AssignedQuizzesSection";
import { ClassroomMaterialsSection } from "../components/ClassroomMaterialsSection";
import { Modal } from "../components/Modal";
import {
  getStudentClassmates,
  getStudentClassroomDetail,
  getStudentClassroomLeaderboard,
  leaveStudentClassroom,
  notifyClassroomsUpdated,
} from "../services/studentClassrooms";
import type {
  StudentClassmate,
  StudentClassroomDetailPayload,
  StudentClassroomLeaderboardEntry,
} from "../types/studentClassroom";

type Tab = "overview" | "materials" | "quizzes" | "classmates" | "leaderboard";

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "S";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function StudentClassroomDetailsPage() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const classroomId = Number(id);

  const tabParam = params.get("tab");
  const activeTab: Tab =
    tabParam === "materials" ||
    tabParam === "quizzes" ||
    tabParam === "classmates" ||
    tabParam === "leaderboard"
      ? tabParam
      : "overview";

  const [detail, setDetail] = useState<StudentClassroomDetailPayload | null>(null);
  const [classmates, setClassmates] = useState<StudentClassmate[]>([]);
  const [classmatesLoaded, setClassmatesLoaded] = useState(false);
  const [leaderboard, setLeaderboard] = useState<StudentClassroomLeaderboardEntry[]>([]);
  const [leaderboardLoaded, setLeaderboardLoaded] = useState(false);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [leaderboardError, setLeaderboardError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!Number.isSafeInteger(classroomId) || classroomId <= 0) {
      setError("Invalid classroom ID.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const payload = await getStudentClassroomDetail(classroomId);
      setDetail(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load classroom.");
    } finally {
      setLoading(false);
    }
  }, [classroomId]);

  useEffect(() => {
    setClassmatesLoaded(false);
    setLeaderboardLoaded(false);
    setLeaderboardError("");
    void loadDetail();
  }, [loadDetail]);

  useEffect(() => {
    if (activeTab !== "classmates" || classmatesLoaded || !detail) return;
    void getStudentClassmates(classroomId)
      .then((res) => {
        setClassmates(res.classmates);
        setClassmatesLoaded(true);
      })
      .catch(() => {});
  }, [activeTab, classmatesLoaded, classroomId, detail]);

  useEffect(() => {
    if (activeTab !== "leaderboard" || leaderboardLoaded || !detail) return;
    setLeaderboardLoading(true);
    setLeaderboardError("");
    void getStudentClassroomLeaderboard(classroomId)
      .then((res) => {
        setLeaderboard(res.leaderboard);
        setLeaderboardLoaded(true);
      })
      .catch((err) => {
        setLeaderboardError(err instanceof Error ? err.message : "Could not load leaderboard.");
      })
      .finally(() => {
        setLeaderboardLoading(false);
      });
  }, [activeTab, leaderboardLoaded, classroomId, detail]);

  const setTab = (next: Tab) => {
    if (next === "overview") params.delete("tab");
    else params.set("tab", next);
    setParams(params, { replace: true });
  };

  const handleLeave = async () => {
    if (leaving || !detail) return;
    setLeaving(true);
    try {
      await leaveStudentClassroom(detail.classroom.id);
      notifyClassroomsUpdated();
      navigate("/student/classrooms", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not leave classroom.");
      setLeaveOpen(false);
    } finally {
      setLeaving(false);
    }
  };

  if (loading) {
    return (
      <div className="page feature-page">
        <div className="h-8 w-44 rounded-lg bg-violet-50 animate-pulse mb-4" />
        <div className="h-44 rounded-2xl bg-violet-50 animate-pulse" />
      </div>
    );
  }

  if (error && !detail) {
    return (
      <div className="page feature-page">
        <Link to="/student/classrooms" className="text-action mb-4">
          <ArrowLeft className="w-4 h-4 mr-1" aria-hidden="true" /> Back to My Classrooms
        </Link>
        <section className="study-result">
          <p className="form-error" role="alert">{error}</p>
        </section>
      </div>
    );
  }

  if (!detail) return null;
  const { classroom, recent_materials, upcoming_quizzes } = detail;

  return (
    <div className="page max-w-[1040px]">
      <Link
        to="/student/classrooms"
        className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-violet-700 hover:text-violet-900 mb-3 no-underline"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>Back to My Classrooms</span>
      </Link>

      {/* Unified Classroom Header */}
      <header className="rounded-2xl border border-violet-100 bg-white p-4 sm:p-6 shadow-sm mb-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-violet-100 text-violet-800 text-xs font-semibold">
                {[classroom.subject, classroom.section].filter(Boolean).join(" · ") || "Classroom"}
              </span>
              <span className="text-xs text-slate-500">
                Teacher: <strong className="text-slate-700">{classroom.teacher_name}</strong>
              </span>
            </div>
            <h1 className="m-0 text-xl sm:text-2xl font-bold tracking-tight text-slate-900 break-words">
              {classroom.name}
            </h1>
            {classroom.description && (
              <p className="m-0 mt-2 text-sm text-slate-600 line-clamp-2 max-w-2xl">
                {classroom.description}
              </p>
            )}
          </div>

          <button
            type="button"
            className="bg-transparent border-0 p-1.5 -mt-1 -mr-1 text-rose-600 hover:text-rose-700 inline-flex items-center justify-center shrink-0 cursor-pointer"
            aria-label="Leave classroom"
            title="Leave classroom"
            onClick={() => setLeaveOpen(true)}
          >
            <LogOut className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </header>

      {error && <p className="form-error mb-3" role="alert">{error}</p>}

      {/* Navigation Tabs */}
      <div
        className="flex flex-wrap sm:inline-flex items-center gap-1.5 w-full sm:w-auto p-1 rounded-xl bg-violet-50/90 border border-violet-100 mb-5"
        role="tablist"
        aria-label="Classroom sections"
      >
        {([
          { id: "overview", label: "Overview", count: null },
          { id: "materials", label: "Materials", fullLabel: "Learning Materials", count: classroom.materials_count },
          { id: "quizzes", label: "Quizzes", fullLabel: "Assigned Quizzes", count: classroom.quizzes_count },
          { id: "classmates", label: "Classmates", count: classroom.classmates_count },
          { id: "leaderboard", label: "Leaderboard", count: null },
        ] as { id: Tab; label: string; fullLabel?: string; count: number | null }[]).map((t) => {
          const isActive = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setTab(t.id)}
              className={`flex-auto sm:flex-initial min-w-0 min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 border-0 cursor-pointer transition ${
                isActive
                  ? "bg-violet-600 text-white shadow-sm"
                  : "bg-transparent text-slate-600 hover:text-violet-700 hover:bg-white/70"
              }`}
            >
              <span className="sm:hidden">{t.label}</span>
              <span className="hidden sm:inline">{t.fullLabel ?? t.label}</span>
              {t.count !== null && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none ${
                    isActive ? "bg-white/20 text-white" : "bg-violet-100 text-violet-700"
                  }`}
                >
                  {t.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {activeTab === "overview" && (
        <div className="space-y-4">
          <section className="rounded-2xl border border-violet-100 bg-white p-4 sm:p-5 shadow-sm">
            <h2 className="m-0 text-base font-bold text-slate-900">About This Classroom</h2>
            <p className="text-sm text-slate-700 whitespace-pre-wrap mt-2 mb-3 leading-relaxed">
              {classroom.description || "No description provided by the teacher."}
            </p>
            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
              <span>Teacher: <strong className="text-slate-700">{classroom.teacher_name}</strong></span>
              <span>Enrolled on {formatDate(classroom.enrolled_at)}</span>
            </div>
          </section>

          {/* Compact Quick Stats */}
          <div className="grid grid-cols-3 gap-2 sm:gap-4">
            <button
              type="button"
              onClick={() => setTab("materials")}
              className="min-w-0 text-center sm:text-left p-2.5 sm:p-4 rounded-2xl border border-violet-100 bg-white hover:border-violet-300 transition cursor-pointer"
            >
              <div className="text-[11px] sm:text-xs font-semibold text-slate-500 truncate">Materials</div>
              <div className="text-lg sm:text-2xl font-bold text-slate-900 mt-0.5">
                {classroom.materials_count}
              </div>
            </button>
            <button
              type="button"
              onClick={() => setTab("quizzes")}
              className="min-w-0 text-center sm:text-left p-2.5 sm:p-4 rounded-2xl border border-violet-100 bg-white hover:border-violet-300 transition cursor-pointer"
            >
              <div className="text-[11px] sm:text-xs font-semibold text-slate-500 truncate">Quizzes</div>
              <div className="text-lg sm:text-2xl font-bold text-slate-900 mt-0.5">
                {classroom.quizzes_count}
              </div>
            </button>
            <button
              type="button"
              onClick={() => setTab("classmates")}
              className="min-w-0 text-center sm:text-left p-2.5 sm:p-4 rounded-2xl border border-violet-100 bg-white hover:border-violet-300 transition cursor-pointer"
            >
              <div className="text-[11px] sm:text-xs font-semibold text-slate-500 truncate">Classmates</div>
              <div className="text-lg sm:text-2xl font-bold text-slate-900 mt-0.5">
                {classroom.classmates_count}
              </div>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <section className="min-w-0 overflow-hidden rounded-2xl border border-violet-100 bg-white p-4 sm:p-5 shadow-sm">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="flex items-center gap-2 m-0 text-base font-bold text-slate-900 min-w-0">
                  <BookOpen className="w-4 h-4 text-violet-600 shrink-0" aria-hidden="true" />
                  <span className="truncate">Recent Materials</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setTab("materials")}
                  className="text-violet-700 hover:text-violet-900 font-semibold text-xs bg-transparent border-0 p-0 cursor-pointer shrink-0"
                >
                  View all
                </button>
              </div>
              {recent_materials.length > 0 ? (
                <ul className="list-none m-0 p-0 divide-y divide-slate-100">
                  {recent_materials.map((m) => (
                    <li key={m.id} className="py-2.5 first:pt-0 last:pb-0 min-w-0">
                      <strong className="block text-sm font-semibold text-slate-900 break-words">
                        {m.title}
                      </strong>
                      <time className="block text-xs text-slate-500 mt-0.5 break-words">
                        {m.file_type.toUpperCase()} · Uploaded {formatDate(m.created_at)}
                      </time>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-500 m-0">No materials uploaded yet.</p>
              )}
            </section>

            <section className="min-w-0 overflow-hidden rounded-2xl border border-violet-100 bg-white p-4 sm:p-5 shadow-sm">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="flex items-center gap-2 m-0 text-base font-bold text-slate-900 min-w-0">
                  <ClipboardList className="w-4 h-4 text-violet-600 shrink-0" aria-hidden="true" />
                  <span className="truncate">Upcoming Quizzes</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setTab("quizzes")}
                  className="text-violet-700 hover:text-violet-900 font-semibold text-xs bg-transparent border-0 p-0 cursor-pointer shrink-0"
                >
                  View all
                </button>
              </div>
              {upcoming_quizzes.length > 0 ? (
                <ul className="list-none m-0 p-0 divide-y divide-slate-100">
                  {upcoming_quizzes.map((q) => (
                    <li key={q.id} className="py-2.5 first:pt-0 last:pb-0 min-w-0">
                      <strong className="block text-sm font-semibold text-slate-900 break-words">
                        {q.title}
                      </strong>
                      <time className="flex items-start gap-1 text-xs text-slate-500 mt-0.5 min-w-0">
                        <CalendarClock className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                        <span className="min-w-0 break-words">
                          {q.question_count} questions · {q.difficulty} · Due {formatDate(q.due_at)}
                        </span>
                      </time>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-500 m-0">No upcoming quizzes right now.</p>
              )}
            </section>
          </div>
        </div>
      )}

      {activeTab === "materials" && (
        <ClassroomMaterialsSection classroomId={classroom.id} />
      )}

      {activeTab === "quizzes" && (
        <AssignedQuizzesSection classroomId={classroom.id} />
      )}

      {activeTab === "classmates" && (
        <section className="rounded-2xl border border-violet-100 bg-white p-4 sm:p-5 shadow-sm" aria-label="Classmates">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="flex items-center gap-2 m-0 text-base font-bold text-slate-900">
              <Users className="w-5 h-5 text-violet-600" aria-hidden="true" />
              <span>Classmates ({classmates.length})</span>
            </h2>
            <span className="text-xs text-slate-500">
              Teacher: <strong className="text-slate-700">{classroom.teacher_name}</strong>
            </span>
          </div>
          {classmates.length > 0 ? (
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {classmates.map((mate) => (
                <div
                  key={mate.id}
                  className={`flex items-center gap-3 p-3 rounded-xl border ${
                    mate.is_self
                      ? "border-violet-300 bg-violet-50/60"
                      : "border-slate-200 bg-white"
                  }`}
                >
                  <div className="w-9 h-9 rounded-full bg-violet-100 text-violet-800 font-bold text-xs flex items-center justify-center shrink-0">
                    {getInitials(mate.name)}
                  </div>
                  <div className="min-w-0">
                    <strong className="text-sm font-semibold text-slate-900 block truncate">
                      {mate.name}
                    </strong>
                    <span className="text-xs text-slate-500">
                      {mate.is_self ? (
                        <span className="font-semibold text-violet-700">You · Student</span>
                      ) : (
                        "Student"
                      )}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500 m-0">Loading classmates…</p>
          )}
        </section>
      )}

      {activeTab === "leaderboard" && (() => {
        const selfEntry = leaderboard.find((e) => e.is_self) ?? null;

        const renderRankBadge = (rank: number | null) => {
          if (rank === null) {
            return (
              <span className="inline-flex items-center justify-center min-w-[28px] h-7 px-2 rounded-full text-xs font-semibold bg-slate-100 text-slate-400">
                —
              </span>
            );
          }
          if (rank === 1) {
            return (
              <span className="inline-flex items-center gap-1 min-w-[28px] h-7 px-2 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200">
                <Crown className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                <span>#1</span>
              </span>
            );
          }
          if (rank === 2) {
            return (
              <span className="inline-flex items-center gap-1 min-w-[28px] h-7 px-2 rounded-full text-xs font-bold bg-slate-200/80 text-slate-800 border border-slate-300">
                <Medal className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                <span>#2</span>
              </span>
            );
          }
          if (rank === 3) {
            return (
              <span className="inline-flex items-center gap-1 min-w-[28px] h-7 px-2 rounded-full text-xs font-bold bg-orange-100 text-orange-800 border border-orange-200">
                <Medal className="w-3.5 h-3.5 text-orange-600" aria-hidden="true" />
                <span>#3</span>
              </span>
            );
          }
          return (
            <span className="inline-flex items-center justify-center min-w-[28px] h-7 px-2 rounded-full text-xs font-bold bg-violet-50 text-violet-700">
              #{rank}
            </span>
          );
        };

        return (
          <section className="study-result mt-0" aria-label="Classroom Leaderboard">
            <div className="section-heading flex-col items-start gap-1 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="flex items-center gap-2 m-0">
                <Trophy className="w-5 h-5 text-amber-500 shrink-0" aria-hidden="true" />
                <span>Classroom Leaderboard</span>
              </h2>
              <span className="text-xs text-slate-500">
                Ranked by correct answers, accuracy, then completed quizzes
              </span>
            </div>

            {leaderboardLoading ? (
              <div className="space-y-2.5 mt-3">
                <div className="h-20 md:h-11 rounded-xl bg-violet-50 animate-pulse" />
                <div className="h-20 md:h-11 rounded-xl bg-violet-50 animate-pulse" />
                <div className="h-20 md:h-11 rounded-xl bg-violet-50 animate-pulse" />
              </div>
            ) : leaderboardError ? (
              <p className="form-error mt-3 mb-0" role="alert">
                {leaderboardError}
              </p>
            ) : leaderboard.length > 0 ? (
              <>
                {selfEntry && (
                  <div className="mt-3 p-3 rounded-xl bg-violet-50/80 border border-violet-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {renderRankBadge(selfEntry.rank)}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold uppercase tracking-wide text-violet-700">
                          Your Standing
                        </div>
                        <div className="text-sm font-bold text-slate-900 truncate">
                          {selfEntry.name}
                        </div>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-2.5 sm:pt-0 border-t sm:border-t-0 border-violet-200/70 text-center sm:text-right sm:flex sm:items-center sm:gap-4">
                      <div>
                        <div className="text-[11px] text-slate-500">Correct</div>
                        <div className="text-sm font-bold text-emerald-700">
                          {selfEntry.total_correct_answers}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">Accuracy</div>
                        <div className="text-sm font-bold text-slate-800">
                          {selfEntry.accuracy_rate !== null ? `${selfEntry.accuracy_rate}%` : "—"}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">Avg Score</div>
                        <div className="text-sm font-bold text-slate-900">
                          {selfEntry.average_score !== null ? `${selfEntry.average_score}%` : "—"}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Mobile Card List */}
                <div className="md:hidden space-y-2.5 mt-3">
                  {leaderboard.map((entry) => (
                    <article
                      key={entry.id}
                      className={`rounded-xl border p-3 transition ${
                        entry.is_self
                          ? "border-violet-300 bg-violet-50/70 ring-1 ring-violet-200"
                          : entry.rank === 1
                          ? "border-amber-200 bg-amber-50/30"
                          : entry.rank === 2
                          ? "border-slate-200 bg-slate-50/60"
                          : entry.rank === 3
                          ? "border-orange-200 bg-orange-50/30"
                          : "border-slate-200 bg-white"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {renderRankBadge(entry.rank)}
                          <div className="w-8 h-8 rounded-full bg-violet-100 text-violet-800 font-bold text-xs flex items-center justify-center shrink-0">
                            {getInitials(entry.name)}
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-sm text-slate-900 truncate">
                              {entry.name}
                            </div>
                            {entry.is_self && (
                              <span className="inline-block text-[11px] font-semibold text-violet-700">
                                You
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="text-sm font-bold text-emerald-700">
                            {entry.total_correct_answers}
                          </div>
                          <div className="text-[11px] text-slate-500">Correct</div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2.5 pt-2.5 border-t border-slate-200/70 text-center">
                        <div className="rounded-lg bg-white/80 px-1.5 py-1 border border-slate-100">
                          <div className="text-[10px] uppercase tracking-wide text-slate-500">
                            Quizzes
                          </div>
                          <div className="text-xs font-semibold text-slate-800 mt-0.5">
                            {entry.completed_count}
                          </div>
                        </div>
                        <div className="rounded-lg bg-white/80 px-1.5 py-1 border border-slate-100">
                          <div className="text-[10px] uppercase tracking-wide text-slate-500">
                            Answered
                          </div>
                          <div className="text-xs font-semibold text-slate-800 mt-0.5">
                            {entry.total_answered_questions}
                          </div>
                        </div>
                        <div className="rounded-lg bg-white/80 px-1.5 py-1 border border-slate-100">
                          <div className="text-[10px] uppercase tracking-wide text-slate-500">
                            Accuracy
                          </div>
                          <div className="text-xs font-semibold text-slate-800 mt-0.5">
                            {entry.accuracy_rate !== null ? `${entry.accuracy_rate}%` : "—"}
                          </div>
                        </div>
                        <div className="rounded-lg bg-white/80 px-1.5 py-1 border border-slate-100">
                          <div className="text-[10px] uppercase tracking-wide text-slate-500">
                            Avg Score
                          </div>
                          <div className="text-xs font-semibold text-slate-900 mt-0.5">
                            {entry.average_score !== null ? `${entry.average_score}%` : "—"}
                          </div>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto mt-3">
                  <table className="w-full text-sm text-left border-collapse">
                    <thead>
                      <tr className="border-b border-violet-100 text-xs uppercase text-slate-500">
                        <th className="py-2 pr-3 font-semibold">Rank</th>
                        <th className="py-2 pr-3 font-semibold">Student</th>
                        <th className="py-2 pr-3 font-semibold text-right">Quizzes</th>
                        <th className="py-2 pr-3 font-semibold text-right">Correct</th>
                        <th className="py-2 pr-3 font-semibold text-right">Answered</th>
                        <th className="py-2 pr-3 font-semibold text-right">Accuracy</th>
                        <th className="py-2 font-semibold text-right">Avg Score</th>
                      </tr>
                    </thead>
                    <tbody>
                      {leaderboard.map((entry) => (
                        <tr
                          key={entry.id}
                          className={`border-b border-slate-100 last:border-0 ${
                            entry.is_self ? "bg-violet-50/70" : ""
                          }`}
                        >
                          <td className="py-2.5 pr-3 font-bold text-slate-700 whitespace-nowrap">
                            {renderRankBadge(entry.rank)}
                          </td>
                          <td className="py-2.5 pr-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-8 h-8 rounded-full bg-violet-100 text-violet-800 font-bold text-xs flex items-center justify-center shrink-0">
                                {getInitials(entry.name)}
                              </div>
                              <span className="font-medium text-slate-900 truncate">
                                {entry.name}{" "}
                                {entry.is_self && (
                                  <span className="text-xs font-semibold text-violet-700">
                                    (You)
                                  </span>
                                )}
                              </span>
                            </div>
                          </td>
                          <td className="py-2.5 pr-3 text-right text-slate-700">
                            {entry.completed_count}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-semibold text-emerald-700">
                            {entry.total_correct_answers}
                          </td>
                          <td className="py-2.5 pr-3 text-right text-slate-600">
                            {entry.total_answered_questions}
                          </td>
                          <td className="py-2.5 pr-3 text-right text-slate-700">
                            {entry.accuracy_rate !== null ? `${entry.accuracy_rate}%` : "—"}
                          </td>
                          <td className="py-2.5 text-right font-semibold text-slate-900">
                            {entry.average_score !== null ? `${entry.average_score}%` : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <p className="storage-note mt-3 mb-0">
                No students or completed quizzes in this classroom yet.
              </p>
            )}
          </section>
        );
      })()}

      {leaveOpen && (
        <Modal title="Leave Classroom?" onClose={() => !leaving && setLeaveOpen(false)}>
          <p className="text-sm text-slate-600">
            Are you sure you want to leave <strong>{classroom.name}</strong>? You will lose access to its materials and quizzes, while your past quiz results will be preserved.
          </p>
          <div className="dialog-actions">
            <button
              type="button"
              className="primary-button"
              disabled={leaving}
              onClick={() => void handleLeave()}
            >
              {leaving ? "Leaving..." : "Leave Classroom"}
            </button>
            <button
              type="button"
              className="secondary-button"
              disabled={leaving}
              onClick={() => setLeaveOpen(false)}
            >
              Cancel
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
