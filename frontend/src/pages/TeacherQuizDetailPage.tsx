import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, Award, CheckCircle2, ClipboardCheck, Lock, Pencil, Users } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { DonutChart, SimpleBarChart } from "../components/AnalyticsCharts";
import { Modal } from "../components/Modal";
import { ApiError } from "../services/api";
import {
  closeTeacherQuiz,
  getTeacherQuiz,
  publishTeacherQuiz,
  updateTeacherQuiz,
} from "../services/teacherQuizzes";
import type { TeacherQuizDetailPayload } from "../types/teacherQuiz";

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleString(undefined, { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
}

function toDatetimeLocal(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function TeacherQuizDetailPage() {
  const { id } = useParams();
  const quizId = Number(id);
  const [data, setData] = useState<TeacherQuizDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  // Edit modal
  const [editOpen, setEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editInstructions, setEditInstructions] = useState("");
  const [editDueAt, setEditDueAt] = useState("");
  const [editTimeLimit, setEditTimeLimit] = useState("");
  const [editAttempts, setEditAttempts] = useState("1");
  const [editError, setEditError] = useState("");

  const load = useCallback(async () => {
    if (!Number.isSafeInteger(quizId) || quizId <= 0) {
      setError("Invalid quiz ID.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      setData(await getTeacherQuiz(quizId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load quiz details.");
    } finally {
      setLoading(false);
    }
  }, [quizId]);

  useEffect(() => {
    void load();
  }, [load]);

  const openEdit = () => {
    if (!data) return;
    setEditTitle(data.quiz.title);
    setEditInstructions(data.quiz.instructions ?? "");
    setEditDueAt(toDatetimeLocal(data.quiz.due_at));
    setEditTimeLimit(data.quiz.time_limit_minutes ? String(data.quiz.time_limit_minutes) : "");
    setEditAttempts(String(data.quiz.allowed_attempts));
    setEditError("");
    setEditOpen(true);
  };

  const handleSaveEdit = async (event: FormEvent) => {
    event.preventDefault();
    if (!data || busy) return;
    if (!editTitle.trim() || !editDueAt) {
      setEditError("Title and deadline are required.");
      return;
    }
    setBusy(true);
    setEditError("");
    try {
      const res = await updateTeacherQuiz(data.quiz.id, {
        title: editTitle.trim(),
        instructions: editInstructions.trim() || null,
        time_limit_minutes: editTimeLimit ? Number(editTimeLimit) : null,
        allowed_attempts: Number(editAttempts),
        starts_at: data.quiz.starts_at,
        due_at: new Date(editDueAt).toISOString(),
        shuffle_questions: data.quiz.shuffle_questions,
        shuffle_choices: data.quiz.shuffle_choices,
      });
      setNotice(res.message);
      setEditOpen(false);
      await load();
    } catch (err) {
      const msg = err instanceof ApiError ? Object.values(err.errors).flat()[0] || err.message : "Could not update quiz.";
      setEditError(msg);
    } finally {
      setBusy(false);
    }
  };

  const toggleStatus = async (action: "publish" | "close") => {
    if (!data || busy) return;
    setBusy(true);
    setError("");
    try {
      const res = action === "publish" ? await publishTeacherQuiz(data.quiz.id) : await closeTeacherQuiz(data.quiz.id);
      setNotice(res.message);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update quiz status.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="page">
        <div className="h-8 w-44 rounded-lg bg-violet-50 animate-pulse mb-4" />
        <div className="h-44 rounded-2xl bg-violet-50 animate-pulse" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="page feature-page">
        <Link to="/teacher/quizzes" className="text-action mb-4">
          <ArrowLeft className="w-4 h-4 mr-1" aria-hidden="true" /> Back to Quizzes
        </Link>
        <section className="study-result"><p className="form-error" role="alert">{error}</p></section>
      </div>
    );
  }

  if (!data) return null;
  const { quiz, performance, analytics, student_results } = data;

  return (
    <div className="page">
      <Link to={`/teacher/classrooms/${quiz.classroom_id}?tab=quizzes`} className="text-action mb-2">
        <ArrowLeft className="w-4 h-4 mr-1" aria-hidden="true" /> Back to {quiz.classroom_name}
      </Link>

      <div className="page-heading flex-wrap">
        <div>
          <p>{quiz.classroom_name} · {quiz.material_title}</p>
          <h1>{quiz.title}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="secondary-button" onClick={openEdit}>
            <Pencil aria-hidden="true" />
            <span>Edit / Extend Deadline</span>
          </button>
          {quiz.status !== "active" ? (
            <button type="button" className="primary-button compact" disabled={busy} onClick={() => void toggleStatus("publish")}>
              <CheckCircle2 aria-hidden="true" />
              <span>Publish Quiz</span>
            </button>
          ) : (
            <button type="button" className="secondary-button" disabled={busy} onClick={() => void toggleStatus("close")}>
              <Lock aria-hidden="true" />
              <span>Close Quiz</span>
            </button>
          )}
        </div>
      </div>

      {notice && <p className="notice" role="status">{notice}</p>}
      {error && <p className="form-error mb-3" role="alert">{error}</p>}

      {/* Performance Summary */}
      <section className="stat-grid lg:grid-cols-4 mb-6" aria-label="Quiz performance summary">
        <article>
          <span className="stat-icon target" aria-hidden="true"><Users /></span>
          <div>
            <strong>{performance.students_completed} / {performance.total_assigned_students}</strong>
            <small>Completed ({performance.students_not_attempted} not attempted)</small>
          </div>
        </article>
        <article>
          <span className="stat-icon target" aria-hidden="true"><ClipboardCheck /></span>
          <div>
            <strong>{performance.total_attempts}</strong>
            <small>Total Attempts</small>
          </div>
        </article>
        <article>
          <span className="stat-icon target" aria-hidden="true"><Award /></span>
          <div>
            <strong>{performance.average_score !== null ? `${performance.average_score}%` : "—"}</strong>
            <small>
              Avg Score
              {performance.highest_score !== null ? ` (${performance.lowest_score}%–${performance.highest_score}%)` : ""}
            </small>
          </div>
        </article>
        <article>
          <span className="stat-icon target" aria-hidden="true"><CheckCircle2 /></span>
          <div>
            <strong>{performance.completion_rate !== null ? `${performance.completion_rate}%` : "—"}</strong>
            <small>Completion Rate</small>
          </div>
        </article>
      </section>

      {/* Quiz Analytics Charts */}
      <div className="grid gap-4 md:grid-cols-2 mb-6">
        <section className="study-result mt-0" aria-label="Question-level accuracy">
          <h2 className="mt-0">Question-Level Accuracy (%)</h2>
          <SimpleBarChart
            data={(analytics?.question_accuracy ?? []).filter((q) => q.accuracy_rate !== null)}
            xKey="label"
            unit="%"
            domain={[0, 100]}
            bars={[{ key: "accuracy_rate", name: "Accuracy (%)", color: "#6d3ceb" }]}
            emptyText="No completed submissions yet to calculate question accuracy."
          />
        </section>

        <section className="study-result mt-0" aria-label="Correct vs incorrect answers">
          <h2 className="mt-0">Correct vs. Incorrect Answers</h2>
          <DonutChart
            data={
              analytics?.answer_breakdown
                ? [
                    { name: "Correct", value: analytics.answer_breakdown.correct },
                    { name: "Incorrect", value: analytics.answer_breakdown.incorrect },
                  ]
                : []
            }
            colors={["#10b981", "#ef4444"]}
            emptyText="No graded answers yet."
          />
        </section>

        <section className="study-result mt-0" aria-label="Score distribution">
          <h2 className="mt-0">Score Distribution</h2>
          <SimpleBarChart
            data={performance.students_completed > 0 ? (analytics?.score_distribution ?? []) : []}
            xKey="label"
            bars={[{ key: "count", name: "Students", color: "#3b82f6" }]}
            emptyText="No completed submissions yet."
          />
        </section>

        <section className="study-result mt-0" aria-label="Submission and completion trends">
          <h2 className="mt-0">Submission & Completion Trends</h2>
          <SimpleBarChart
            data={analytics?.submission_trend ?? []}
            xKey="date"
            bars={[
              { key: "submissions", name: "Started", color: "#94a3b8" },
              { key: "completed", name: "Completed", color: "#10b981" },
            ]}
            emptyText="No submission activity yet."
          />
        </section>
      </div>

      {analytics?.most_missed && analytics.most_missed.length > 0 && (
        <section className="study-result mt-0 mb-6" aria-label="Most frequently missed questions">
          <h2 className="mt-0">Most Frequently Missed Questions</h2>
          <ul className="activity-list">
            {analytics.most_missed.map((q) => (
              <li key={q.index}>
                <strong className="text-sm text-slate-900">{q.label}. {q.prompt}</strong>
                <time>
                  Missed {q.incorrect_count}/{q.attempt_count} times · Accuracy: {q.accuracy_rate}%
                </time>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Student Results */}
        <section className="study-result mt-0" aria-label="Student results">
          <h2 className="mt-0">Student Submissions ({student_results.length})</h2>
          {student_results.length > 0 ? (
            <>
              <div className="md:hidden space-y-2.5">
                {student_results.map((r) => (
                  <div key={r.session_id} className="p-3 rounded-xl border border-violet-100 bg-violet-50/30 space-y-1">
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <Link
                        to={`/teacher/performance/students/${r.student_id}`}
                        className="font-semibold text-sm text-violet-700 hover:underline break-words min-w-0"
                      >
                        {r.student_name}
                      </Link>
                      <span className="text-xs font-semibold text-slate-900 shrink-0">
                        {r.completed && r.total ? `${r.score}/${r.total} (${r.percentage}%)` : "In progress"}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500">{formatDate(r.submitted_at)}</div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-violet-100 text-slate-500 text-xs uppercase">
                      <th className="py-2 pr-3 font-semibold">Student</th>
                      <th className="py-2 pr-3 font-semibold">Score</th>
                      <th className="py-2 font-semibold">Submitted</th>
                    </tr>
                  </thead>
                  <tbody>
                    {student_results.map((r) => (
                      <tr key={r.session_id} className="border-b border-slate-100 last:border-0">
                        <td className="py-2.5 pr-3">
                          <Link to={`/teacher/performance/students/${r.student_id}`} className="font-semibold text-violet-700 hover:underline">
                            {r.student_name}
                          </Link>
                        </td>
                        <td className="py-2.5 pr-3 font-semibold">
                          {r.completed && r.total ? `${r.score}/${r.total} (${r.percentage}%)` : "In progress"}
                        </td>
                        <td className="py-2.5 text-xs text-slate-500">{formatDate(r.submitted_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <p className="storage-note mb-0">No student submissions yet.</p>
          )}
        </section>

        {/* Questions Preview */}
        <section className="study-result mt-0" aria-label="Generated questions">
          <h2 className="mt-0">Questions ({quiz.questions.length})</h2>
          <p className="storage-note">
            Due {formatDate(quiz.due_at)} · {quiz.allowed_attempts} attempt(s) ·{" "}
            {quiz.time_limit_minutes ? `${quiz.time_limit_minutes} min limit` : "No time limit"}
          </p>
          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {quiz.questions.map((q, idx) => (
              <div key={idx} className="p-3 rounded-xl border border-violet-100 bg-violet-50/30 text-xs">
                <strong className="block text-slate-900 mb-1">{idx + 1}. {q.prompt}</strong>
                <span className="text-emerald-700 font-semibold">Answer: {q.answers.join(", ")}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {editOpen && (
        <Modal title="Edit Quiz Details" onClose={() => !busy && setEditOpen(false)}>
          <form className="standard-form" onSubmit={(e) => void handleSaveEdit(e)} noValidate>
            {editError && <p className="form-error" role="alert">{editError}</p>}
            <label>
              Title *
              <input required maxLength={200} value={editTitle} onChange={(e) => setEditTitle(e.target.value)} disabled={busy} />
            </label>
            <label>
              Instructions (optional)
              <textarea rows={2} maxLength={2000} value={editInstructions} onChange={(e) => setEditInstructions(e.target.value)} disabled={busy} />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label>
                Time Limit (minutes)
                <input type="number" min={1} max={240} placeholder="No limit" value={editTimeLimit} onChange={(e) => setEditTimeLimit(e.target.value)} disabled={busy} />
              </label>
              <label>
                Allowed Attempts *
                <input type="number" min={1} max={20} required value={editAttempts} onChange={(e) => setEditAttempts(e.target.value)} disabled={busy} />
              </label>
            </div>
            <label>
              Deadline *
              <input type="datetime-local" required value={editDueAt} onChange={(e) => setEditDueAt(e.target.value)} disabled={busy} />
            </label>
            <div className="dialog-actions">
              <button type="submit" className="primary-button" disabled={busy}>{busy ? "Saving..." : "Save changes"}</button>
              <button type="button" className="secondary-button" disabled={busy} onClick={() => setEditOpen(false)}>Cancel</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
