import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, ClipboardList, Eye, Lock, Plus, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { Modal } from "./Modal";
import {
  closeTeacherQuiz,
  deleteTeacherQuiz,
  listTeacherQuizzes,
  publishTeacherQuiz,
} from "../services/teacherQuizzes";
import type { TeacherQuizSummary } from "../types/teacherQuiz";

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleString(undefined, { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
}

export function ClassroomQuizzesSection({ classroomId }: { classroomId: number }) {
  const [quizzes, setQuizzes] = useState<TeacherQuizSummary[]>([]);
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "draft" | "closed">("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<TeacherQuizSummary | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await listTeacherQuizzes({
        classroom_id: classroomId,
        status: statusFilter,
      });
      setQuizzes(res.quizzes);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load classroom quizzes.");
    } finally {
      setLoading(false);
    }
  }, [classroomId, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const handlePublish = async (q: TeacherQuizSummary) => {
    if (busyId !== null) return;
    setBusyId(q.id);
    setError("");
    try {
      const res = await publishTeacherQuiz(q.id);
      setNotice(res.message);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not publish quiz.");
    } finally {
      setBusyId(null);
    }
  };

  const handleClose = async (q: TeacherQuizSummary) => {
    if (busyId !== null) return;
    setBusyId(q.id);
    setError("");
    try {
      const res = await closeTeacherQuiz(q.id);
      setNotice(res.message);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not close quiz.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete || busyId !== null) return;
    setBusyId(confirmDelete.id);
    setError("");
    try {
      await deleteTeacherQuiz(confirmDelete.id);
      setNotice(`Deleted "${confirmDelete.title}".`);
      setConfirmDelete(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete quiz.");
      setConfirmDelete(null);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="rounded-2xl border border-violet-100 bg-white p-4 sm:p-5 shadow-sm" aria-label="Classroom quizzes and assignments">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h2 className="flex items-center gap-2 m-0 text-base font-bold text-slate-900">
          <ClipboardList className="w-5 h-5 text-violet-600 shrink-0" aria-hidden="true" />
          <span>Quizzes & Assignments ({quizzes.length})</span>
        </h2>
        <Link to={`/teacher/quizzes/create?classroom_id=${classroomId}`} className="primary-button w-full sm:w-auto min-h-[40px] inline-flex items-center justify-center gap-2 no-underline">
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Create Quiz</span>
        </Link>
      </div>

      {notice && <p className="notice mt-3" role="status">{notice}</p>}
      {error && <p className="form-error mt-3" role="alert">{error}</p>}

      <div className="flex flex-wrap sm:inline-flex items-center gap-1 w-full sm:w-auto p-1 rounded-xl bg-violet-50/90 border border-violet-100 my-4" role="group" aria-label="Filter quizzes by status">
        {(["all", "active", "draft", "closed"] as const).map((status) => {
          const isActive = statusFilter === status;
          return (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`flex-auto sm:flex-initial min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold border-0 cursor-pointer transition ${
                isActive
                  ? "bg-violet-600 text-white shadow-sm"
                  : "bg-transparent text-slate-600 hover:text-violet-700 hover:bg-white/70"
              }`}
            >
              {status === "all" ? "All" : status === "active" ? "Published" : status === "draft" ? "Drafts" : "Closed"}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="space-y-3" aria-hidden="true">
          <div className="h-20 rounded-xl bg-violet-50 animate-pulse" />
          <div className="h-20 rounded-xl bg-violet-50 animate-pulse" />
        </div>
      ) : quizzes.length > 0 ? (
        <div className="grid gap-3">
          {quizzes.map((q) => (
            <article
              key={q.id}
              className="p-4 rounded-xl border border-violet-100 bg-white flex flex-col md:flex-row md:items-center justify-between gap-3"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="m-0 text-sm font-bold text-slate-900 break-words">{q.title}</h3>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                      q.status === "active"
                        ? "bg-emerald-100 text-emerald-700"
                        : q.status === "draft"
                        ? "bg-amber-100 text-amber-800"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {q.status === "active" ? "Published" : q.status === "draft" ? "Draft" : "Closed"}
                  </span>
                </div>
                <p className="m-0 text-xs text-violet-700 font-medium">
                  Source: {q.material_title}
                </p>
                <p className="m-0 text-xs text-slate-500">
                  {q.question_count} questions · {q.difficulty} · Due {formatDate(q.due_at)} ·{" "}
                  <strong>{q.completed_count}</strong> submitted ({q.students_count} enrolled)
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Link to={`/teacher/quizzes/${q.id}`} className="secondary-button min-h-[36px] px-3 text-xs">
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Details & Results</span>
                </Link>
                {q.status !== "active" && (
                  <button
                    type="button"
                    disabled={busyId === q.id}
                    onClick={() => void handlePublish(q)}
                    className="primary-button compact min-h-[36px] px-3 text-xs"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Publish</span>
                  </button>
                )}
                {q.status === "active" && (
                  <button
                    type="button"
                    disabled={busyId === q.id}
                    onClick={() => void handleClose(q)}
                    className="secondary-button min-h-[36px] px-3 text-xs"
                  >
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Close</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={busyId === q.id}
                  onClick={() => setConfirmDelete(q)}
                  aria-label={`Delete ${q.title}`}
                  className="p-2 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 bg-transparent border border-slate-200 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="empty-state py-8">
          <ClipboardList aria-hidden="true" />
          <h3>No quizzes in this classroom yet</h3>
          <p className="text-sm text-slate-500 mb-3">
            Create an AI-generated quiz from this classroom&apos;s uploaded learning materials.
          </p>
          <Link to={`/teacher/quizzes/create?classroom_id=${classroomId}`} className="primary-button compact">
            <Plus aria-hidden="true" />
            <span>Create Quiz</span>
          </Link>
        </div>
      )}

      {confirmDelete && (
        <Modal title="Delete Quiz?" onClose={() => busyId === null && setConfirmDelete(null)}>
          <p className="text-sm text-slate-600">
            Are you sure you want to delete <strong>{confirmDelete.title}</strong>? Students will no longer see this quiz.
          </p>
          <div className="dialog-actions">
            <button
              type="button"
              className="primary-button"
              disabled={busyId === confirmDelete.id}
              onClick={() => void handleDelete()}
            >
              {busyId === confirmDelete.id ? "Deleting..." : "Delete Quiz"}
            </button>
            <button
              type="button"
              className="secondary-button"
              disabled={busyId === confirmDelete.id}
              onClick={() => setConfirmDelete(null)}
            >
              Cancel
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
