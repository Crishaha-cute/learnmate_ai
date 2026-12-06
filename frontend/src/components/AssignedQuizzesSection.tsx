import { useCallback, useEffect, useState } from "react";
import { CalendarClock, CheckCircle2, ClipboardList, Clock, Play } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { ApiError } from "../services/api";
import { listStudentAssignedQuizzes, startStudentAssignedQuiz } from "../services/studentAssignedQuizzes";
import type { StudentAssignedQuiz, StudentAssignedQuizStatus } from "../types/teacherQuiz";

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleString(undefined, { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
}

function statusBadge(status: StudentAssignedQuizStatus) {
  switch (status) {
    case "upcoming":
      return { label: "Upcoming", className: "bg-slate-100 text-slate-700" };
    case "available":
      return { label: "Available", className: "bg-violet-100 text-violet-800" };
    case "in_progress":
      return { label: "In Progress", className: "bg-amber-100 text-amber-800" };
    case "completed":
      return { label: "Completed", className: "bg-emerald-100 text-emerald-700" };
    case "overdue":
      return { label: "Overdue", className: "bg-rose-100 text-rose-700" };
  }
}

export function AssignedQuizzesSection({ classroomId }: { classroomId?: number }) {
  const navigate = useNavigate();
  const [quizzes, setQuizzes] = useState<StudentAssignedQuiz[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [startingId, setStartingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await listStudentAssignedQuizzes();
      const filtered = classroomId
        ? res.quizzes.filter((q) => q.classroom_id === classroomId)
        : res.quizzes;
      setQuizzes(filtered);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load assigned quizzes.");
    } finally {
      setLoading(false);
    }
  }, [classroomId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleStart = async (quiz: StudentAssignedQuiz) => {
    if (startingId !== null) return;
    if (quiz.in_progress_session_id) {
      navigate(`/assigned-quizzes/session/${quiz.in_progress_session_id}`);
      return;
    }
    setStartingId(quiz.id);
    setError("");
    try {
      const res = await startStudentAssignedQuiz(quiz.id);
      navigate(`/assigned-quizzes/session/${res.session.id}`);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? Object.values(err.errors).flat()[0] || err.message
          : "Could not start quiz.";
      setError(msg);
    } finally {
      setStartingId(null);
    }
  };

  if (loading) {
    return (
      <section className={classroomId ? "rounded-2xl border border-violet-100 bg-white p-4 sm:p-5 shadow-sm" : "study-result mt-4"} aria-label="Assigned Quizzes">
        <h2 className="mt-0 text-base font-bold text-slate-900">Assigned Quizzes</h2>
        <div className="h-20 rounded-xl bg-violet-50 animate-pulse mt-3" />
      </section>
    );
  }

  return (
    <section className={classroomId ? "rounded-2xl border border-violet-100 bg-white p-4 sm:p-5 shadow-sm" : "study-result mt-4"} aria-label="Assigned Quizzes">
      <div className="section-heading">
        <h2 className="flex items-center gap-2 m-0">
          <ClipboardList className="w-5 h-5 text-violet-600" aria-hidden="true" />
          <span>Assigned Quizzes ({quizzes.length})</span>
        </h2>
      </div>

      {error && <p className="form-error mt-2" role="alert">{error}</p>}

      {quizzes.length > 0 ? (
        <div className="grid gap-3 mt-3">
          {quizzes.map((q) => {
            const badge = statusBadge(q.student_status);
            const canAttempt =
              q.student_status === "available" ||
              q.student_status === "in_progress" ||
              (q.student_status === "completed" &&
                q.attempts_used < q.allowed_attempts &&
                (!q.due_at || new Date(q.due_at).getTime() > Date.now()));

            return (
              <article
                key={q.id}
                className="p-4 rounded-xl border border-violet-100 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="m-0 text-sm font-bold text-slate-900">{q.title}</h3>
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${badge.className}`}>
                      {badge.label}
                    </span>
                    {q.best_percentage !== null && (
                      <span className="text-xs font-semibold text-emerald-700">
                        Best: {q.best_percentage}%
                      </span>
                    )}
                  </div>
                  <p className="m-0 text-xs text-violet-700 font-medium">
                    {q.classroom_name} · {q.teacher_name} · Source: {q.material_title}
                  </p>
                  <p className="m-0 text-xs text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span>{q.question_count} questions · {q.difficulty}</span>
                    {q.time_limit_minutes && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" aria-hidden="true" /> {q.time_limit_minutes} min
                      </span>
                    )}
                    <span>Attempts: {q.attempts_used}/{q.allowed_attempts}</span>
                    <span className="inline-flex items-center gap-1">
                      <CalendarClock className="w-3 h-3" aria-hidden="true" /> Due {formatDate(q.due_at)}
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {canAttempt && (
                    <button
                      type="button"
                      disabled={startingId === q.id}
                      onClick={() => void handleStart(q)}
                      className="primary-button compact"
                    >
                      <Play className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {startingId === q.id
                          ? "Opening..."
                          : q.in_progress_session_id
                          ? "Resume Quiz"
                          : q.attempts_used > 0
                          ? "Retake Quiz"
                          : "Start Quiz"}
                      </span>
                    </button>
                  )}
                  {q.latest_session_id && (
                    <button
                      type="button"
                      onClick={() => navigate(`/assigned-quizzes/session/${q.latest_session_id}`)}
                      className="secondary-button min-h-[38px] px-3 text-xs"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>View Result</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <p className="storage-note mb-0">No assigned quizzes from your classrooms right now.</p>
      )}
    </section>
  );
}
