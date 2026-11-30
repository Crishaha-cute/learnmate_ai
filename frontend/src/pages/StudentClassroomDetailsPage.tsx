import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  CalendarClock,
  ClipboardList,
  LogOut,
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
    <div className="page feature-page">
      <Link to="/student/classrooms" className="text-action mb-2">
        <ArrowLeft className="w-4 h-4 mr-1" aria-hidden="true" /> Back to My Classrooms
      </Link>

      <div className="page-heading flex-wrap">
        <div>
          <p>
            {[classroom.subject, classroom.section].filter(Boolean).join(" · ") || "Classroom"} · Teacher: {classroom.teacher_name}
          </p>
          <h1>{classroom.name}</h1>
        </div>
        <button
          type="button"
          className="secondary-button danger-text"
          onClick={() => setLeaveOpen(true)}
        >
          <LogOut aria-hidden="true" />
          <span>Leave Classroom</span>
        </button>
      </div>

      {error && <p className="form-error mb-3" role="alert">{error}</p>}

      {/* Navigation Tabs */}
      <div
        className="grid grid-cols-2 sm:inline-flex sm:flex-wrap gap-1.5 p-1 rounded-xl bg-violet-50/90 border border-violet-100 mb-4"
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
              className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 border-0 cursor-pointer transition ${
                isActive
                  ? "bg-violet-600 text-white shadow-sm"
                  : "bg-transparent text-slate-600 hover:text-violet-700 hover:bg-white/70"
              }`}
            >
              <span className="truncate sm:hidden">{t.label}</span>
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
          <section className="study-result mt-0">
            <h2 className="mt-0">Classroom Overview</h2>
            <p className="text-sm text-slate-700 whitespace-pre-wrap">
              {classroom.description || "No description provided by the teacher."}
            </p>
            <p className="storage-note mb-0">
              Teacher: <strong>{classroom.teacher_name}</strong> · Enrolled on {formatDate(classroom.enrolled_at)}
            </p>
          </section>

          <div className="grid gap-4 md:grid-cols-2">
            <section className="study-result mt-0">
              <div className="section-heading">
                <h2 className="flex items-center gap-2 m-0">
                  <BookOpen className="w-5 h-5 text-violet-600" aria-hidden="true" />
                  <span>Recent Materials</span>
                </h2>
                <button type="button" onClick={() => setTab("materials")} className="text-violet-700 font-semibold text-xs bg-transparent border-0 p-0 cursor-pointer">
                  View all
                </button>
              </div>
              {recent_materials.length > 0 ? (
                <ul className="activity-list">
                  {recent_materials.map((m) => (
                    <li key={m.id}>
                      <strong className="text-sm text-slate-900">{m.title}</strong>
                      <time>{m.file_type.toUpperCase()} · Uploaded {formatDate(m.created_at)}</time>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="storage-note mb-0">No materials uploaded yet.</p>
              )}
            </section>

            <section className="study-result mt-0">
              <div className="section-heading">
                <h2 className="flex items-center gap-2 m-0">
                  <ClipboardList className="w-5 h-5 text-violet-600" aria-hidden="true" />
                  <span>Upcoming Quizzes</span>
                </h2>
                <button type="button" onClick={() => setTab("quizzes")} className="text-violet-700 font-semibold text-xs bg-transparent border-0 p-0 cursor-pointer">
                  View all
                </button>
              </div>
              {upcoming_quizzes.length > 0 ? (
                <ul className="activity-list">
                  {upcoming_quizzes.map((q) => (
                    <li key={q.id}>
                      <strong className="text-sm text-slate-900">{q.title}</strong>
                      <time className="flex items-center gap-1">
                        <CalendarClock className="w-3 h-3" aria-hidden="true" />
                        <span>{q.question_count} questions · {q.difficulty} · Due {formatDate(q.due_at)}</span>
                      </time>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="storage-note mb-0">No upcoming quizzes right now.</p>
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
        <section className="study-result mt-0" aria-label="Classmates">
          <h2 className="flex items-center gap-2 mt-0">
            <Users className="w-5 h-5 text-violet-600" aria-hidden="true" />
            <span>Classmates ({classmates.length})</span>
          </h2>
          {classmates.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 mt-3">
              {classmates.map((mate) => (
                <div
                  key={mate.id}
                  className="flex items-center gap-3 p-3 rounded-xl border border-violet-100 bg-white"
                >
                  <div className="w-9 h-9 rounded-full bg-violet-100 text-violet-800 font-bold text-xs flex items-center justify-center shrink-0">
                    {getInitials(mate.name)}
                  </div>
                  <div className="min-w-0">
                    <strong className="text-sm text-slate-900 block truncate">
                      {mate.name} {mate.is_self && <span className="text-xs text-violet-700">(You)</span>}
                    </strong>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="storage-note mb-0">Loading classmates…</p>
          )}
        </section>
      )}

      {activeTab === "leaderboard" && (
        <section className="study-result mt-0" aria-label="Classroom Leaderboard">
          <div className="section-heading">
            <h2 className="flex items-center gap-2 m-0">
              <Trophy className="w-5 h-5 text-amber-500" aria-hidden="true" />
              <span>Classroom Leaderboard</span>
            </h2>
            <span className="text-xs text-slate-500">
              Ranked by correct answers, accuracy, then completed quizzes
            </span>
          </div>

          {leaderboardLoading ? (
            <div className="space-y-2 mt-3">
              <div className="h-10 rounded-lg bg-violet-50 animate-pulse" />
              <div className="h-10 rounded-lg bg-violet-50 animate-pulse" />
              <div className="h-10 rounded-lg bg-violet-50 animate-pulse" />
            </div>
          ) : leaderboardError ? (
            <p className="form-error mt-3 mb-0" role="alert">
              {leaderboardError}
            </p>
          ) : leaderboard.length > 0 ? (
            <div className="overflow-x-auto mt-3">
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
                        {entry.rank !== null ? (
                          <span
                            className={`inline-flex items-center justify-center min-w-[26px] h-6 px-1.5 rounded-full text-xs ${
                              entry.rank === 1
                                ? "bg-amber-100 text-amber-800"
                                : entry.rank === 2
                                ? "bg-slate-200 text-slate-800"
                                : entry.rank === 3
                                ? "bg-orange-100 text-orange-800"
                                : "bg-violet-50 text-violet-700"
                            }`}
                          >
                            #{entry.rank}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-full bg-violet-100 text-violet-800 font-bold text-xs flex items-center justify-center shrink-0">
                            {getInitials(entry.name)}
                          </div>
                          <span className="font-medium text-slate-900 truncate">
                            {entry.name}{" "}
                            {entry.is_self && (
                              <span className="text-xs font-semibold text-violet-700">(You)</span>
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
          ) : (
            <p className="storage-note mt-3 mb-0">
              No students or completed quizzes in this classroom yet.
            </p>
          )}
        </section>
      )}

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
