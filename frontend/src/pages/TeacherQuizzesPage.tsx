import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, ClipboardList, Eye, Lock, Plus, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { Modal } from "../components/Modal";
import { listTeacherClassrooms } from "../services/teacherClassrooms";
import {
  closeTeacherQuiz,
  deleteTeacherQuiz,
  listTeacherQuizzes,
  publishTeacherQuiz,
} from "../services/teacherQuizzes";
import type { TeacherClassroom } from "../types/teacherClassroom";
import type { TeacherQuizSummary } from "../types/teacherQuiz";

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleString(undefined, { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
}

export function TeacherQuizzesPage() {
  const [quizzes, setQuizzes] = useState<TeacherQuizSummary[]>([]);
  const [classrooms, setClassrooms] = useState<TeacherClassroom[]>([]);
  const [classroomFilter, setClassroomFilter] = useState<number | "">("");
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
      const [quizRes, classRes] = await Promise.all([
        listTeacherQuizzes({
          classroom_id: classroomFilter ? Number(classroomFilter) : undefined,
          status: statusFilter,
        }),
        listTeacherClassrooms({ status: "active" }),
      ]);
      setQuizzes(quizRes.quizzes);
      setClassrooms(classRes.classrooms);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load quizzes.");
    } finally {
      setLoading(false);
    }
  }, [classroomFilter, statusFilter]);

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
    <div className="page">
      <div className="page-heading">
        <div>
          <p>Teacher Portal</p>
          <h1>Quizzes & Assignments</h1>
        </div>
        <Link to="/teacher/quizzes/create" className="primary-button compact">
          <Plus aria-hidden="true" />
          <span>Create Quiz</span>
        </Link>
      </div>

      {notice && <p className="notice" role="status">{notice}</p>}
      {error && <p className="form-error mb-3" role="alert">{error}</p>}

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <select
          value={classroomFilter}
          onChange={(e) => setClassroomFilter(e.target.value ? Number(e.target.value) : "")}
          aria-label="Filter by classroom"
          className="w-full sm:w-auto max-w-full min-w-0 min-h-[42px] px-3 rounded-xl border border-violet-200 bg-white text-sm"
        >
          <option value="">All Classrooms</option>
          {classrooms.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>

        <div className="filter-row pb-0" role="group" aria-label="Filter quizzes by status">
          {(["all", "active", "draft", "closed"] as const).map((status) => (
            <button
              key={status}
              type="button"
              className={statusFilter === status ? "active" : ""}
              onClick={() => setStatusFilter(status)}
            >
              {status === "all" ? "All" : status === "active" ? "Published" : status === "draft" ? "Drafts" : "Closed"}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="space-y-3" aria-hidden="true">
          <div className="h-24 rounded-2xl bg-violet-50 animate-pulse" />
          <div className="h-24 rounded-2xl bg-violet-50 animate-pulse" />
        </div>
      ) : quizzes.length > 0 ? (
        <div className="grid grid-cols-1 gap-4">
          {quizzes.map((q) => (
            <article
              key={q.id}
              className="min-w-0 p-4 sm:p-5 rounded-2xl border border-violet-100 bg-white shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="m-0 text-base font-bold text-slate-900 break-words">{q.title}</h2>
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
                <p className="m-0 text-xs text-violet-700 font-medium break-words">
                  {q.classroom_name} · Source: {q.material_title}
                </p>
                <p className="m-0 text-xs text-slate-500">
                  {q.question_count} questions · {q.difficulty} · Due {formatDate(q.due_at)} ·{" "}
                  <strong>{q.completed_count}</strong> submitted ({q.students_count} enrolled)
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <Link to={`/teacher/quizzes/${q.id}`} className="secondary-button min-h-[38px] px-3 text-xs">
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Details & Results</span>
                </Link>
                {q.status !== "active" && (
                  <button
                    type="button"
                    disabled={busyId === q.id}
                    onClick={() => void handlePublish(q)}
                    className="primary-button compact min-h-[38px] px-3 text-xs"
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
                    className="secondary-button min-h-[38px] px-3 text-xs"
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
        <section className="study-result empty-state">
          <ClipboardList aria-hidden="true" />
          <h2>No quizzes yet</h2>
          <p className="text-sm text-slate-500 mb-4">
            Select a classroom and learning material, and LearnMate AI will generate quiz questions automatically.
          </p>
          <Link to="/teacher/quizzes/create" className="primary-button compact">
            <Plus aria-hidden="true" />
            <span>Create Quiz</span>
          </Link>
        </section>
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
    </div>
  );
}
