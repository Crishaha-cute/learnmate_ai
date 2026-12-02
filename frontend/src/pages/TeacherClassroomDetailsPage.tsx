import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  BookOpen,
  Check,
  ClipboardList,
  Copy,
  Pencil,
  RefreshCw,
  ShieldOff,
  Trash2,
  UserMinus,
  Users,
} from "lucide-react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ClassroomMaterialsSection } from "../components/ClassroomMaterialsSection";
import { ClassroomQuizzesSection } from "../components/ClassroomQuizzesSection";
import { TeacherPerformanceView } from "../components/TeacherPerformanceView";
import { Modal } from "../components/Modal";
import { ApiError } from "../services/api";
import {
  archiveTeacherClassroom,
  deleteTeacherClassroom,
  disableClassroomCode,
  getTeacherClassroom,
  regenerateClassroomCode,
  removeClassroomStudent,
  restoreTeacherClassroom,
  updateTeacherClassroom,
} from "../services/teacherClassrooms";
import type { ClassroomDetailPayload, ClassroomStudent } from "../types/teacherClassroom";

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export function TeacherClassroomDetailsPage() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const classroomId = Number(id);
  const activeTab =
    params.get("tab") === "materials"
      ? "materials"
      : params.get("tab") === "quizzes"
      ? "quizzes"
      : params.get("tab") === "performance"
      ? "performance"
      : "overview";

  const [detail, setDetail] = useState<ClassroomDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);

  // Edit modal
  const [editOpen, setEditOpen] = useState(false);
  const [name, setName] = useState("");
  const [subject, setSubject] = useState("");
  const [section, setSection] = useState("");
  const [description, setDescription] = useState("");
  const [editError, setEditError] = useState("");
  const [saving, setSaving] = useState(false);

  // Confirmation modal
  const [confirm, setConfirm] = useState<
    | { type: "archive" | "restore" | "delete" | "regenerate" | "disable" }
    | { type: "remove-student"; student: ClassroomStudent }
    | null
  >(null);
  const [busy, setBusy] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!Number.isSafeInteger(classroomId) || classroomId <= 0) {
      setError("Invalid classroom ID.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const payload = await getTeacherClassroom(classroomId);
      setDetail(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load classroom details.");
    } finally {
      setLoading(false);
    }
  }, [classroomId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const firstError = (err: unknown, fallback: string) => {
    if (err instanceof ApiError) {
      return Object.values(err.errors).flat()[0] || err.message;
    }
    return err instanceof Error ? err.message : fallback;
  };

  const openEdit = () => {
    if (!detail) return;
    setName(detail.classroom.name);
    setSubject(detail.classroom.subject);
    setSection(detail.classroom.section ?? "");
    setDescription(detail.classroom.description ?? "");
    setEditError("");
    setEditOpen(true);
  };

  const handleSaveEdit = async (event: FormEvent) => {
    event.preventDefault();
    if (!detail || saving) return;
    const cleanName = name.trim();
    const cleanSubject = subject.trim();
    if (!cleanName) {
      setEditError("Classroom name is required.");
      return;
    }
    if (!cleanSubject) {
      setEditError("Subject is required.");
      return;
    }

    setSaving(true);
    setEditError("");
    try {
      const res = await updateTeacherClassroom(detail.classroom.id, {
        name: cleanName,
        subject: cleanSubject,
        section: section.trim() || null,
        description: description.trim() || null,
      });
      setDetail((prev) => (prev ? { ...prev, classroom: res.classroom } : prev));
      setEditOpen(false);
      setNotice(res.message || "Classroom updated.");
    } catch (err) {
      setEditError(firstError(err, "Could not update classroom."));
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = async () => {
    if (!detail) return;
    try {
      await navigator.clipboard.writeText(detail.classroom.join_code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy join code.");
    }
  };

  const runConfirm = async () => {
    if (!confirm || !detail || busy) return;
    setBusy(true);
    setError("");
    try {
      const cid = detail.classroom.id;
      if (confirm.type === "archive") {
        const res = await archiveTeacherClassroom(cid);
        setDetail((prev) => (prev ? { ...prev, classroom: res.classroom } : prev));
        setNotice(res.message || "Classroom archived.");
      } else if (confirm.type === "restore") {
        const res = await restoreTeacherClassroom(cid);
        setDetail((prev) => (prev ? { ...prev, classroom: res.classroom } : prev));
        setNotice(res.message || "Classroom restored.");
      } else if (confirm.type === "regenerate") {
        const res = await regenerateClassroomCode(cid);
        setDetail((prev) => (prev ? { ...prev, classroom: res.classroom } : prev));
        setNotice(res.message || "Join code regenerated.");
      } else if (confirm.type === "disable") {
        const res = await disableClassroomCode(cid);
        setDetail((prev) => (prev ? { ...prev, classroom: res.classroom } : prev));
        setNotice(res.message || "Join code disabled.");
      } else if (confirm.type === "remove-student") {
        const res = await removeClassroomStudent(cid, confirm.student.id);
        setDetail((prev) =>
          prev
            ? {
                ...prev,
                students: prev.students.filter((s) => s.id !== confirm.student.id),
                classroom: {
                  ...prev.classroom,
                  students_count: Math.max(0, prev.classroom.students_count - 1),
                },
              }
            : prev
        );
        setNotice(res.message || "Student removed.");
      } else if (confirm.type === "delete") {
        await deleteTeacherClassroom(cid);
        navigate("/teacher/classrooms", { replace: true });
        return;
      }
      setConfirm(null);
    } catch (err) {
      setError(firstError(err, "Action failed."));
      setConfirm(null);
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="page">
        <div className="h-8 w-40 rounded-lg bg-violet-50 animate-pulse mb-4" />
        <div className="h-44 rounded-2xl bg-violet-50 animate-pulse mb-4" />
        <div className="h-56 rounded-2xl bg-violet-50 animate-pulse" />
      </div>
    );
  }

  if (error && !detail) {
    return (
      <div className="page feature-page">
        <Link to="/teacher/classrooms" className="text-action mb-4">
          <ArrowLeft className="w-4 h-4 mr-1" aria-hidden="true" /> Back to Classrooms
        </Link>
        <section className="study-result">
          <p className="form-error" role="alert">{error}</p>
        </section>
      </div>
    );
  }

  if (!detail) return null;
  const { classroom, students, assignments } = detail;

  return (
    <div className="page">
      <Link to="/teacher/classrooms" className="text-action mb-2">
        <ArrowLeft className="w-4 h-4 mr-1" aria-hidden="true" /> Back to Classrooms
      </Link>

      <div className="page-heading flex-wrap">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="m-0">{classroom.subject}{classroom.section ? ` · ${classroom.section}` : ""}</p>
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                classroom.status === "archived"
                  ? "bg-slate-100 text-slate-600"
                  : "bg-emerald-100 text-emerald-700"
              }`}
            >
              {classroom.status === "archived" ? "Archived" : "Active"}
            </span>
          </div>
          <h1>{classroom.name}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="secondary-button" onClick={openEdit}>
            <Pencil aria-hidden="true" />
            <span>Edit</span>
          </button>
          {classroom.status === "active" ? (
            <button type="button" className="secondary-button" onClick={() => setConfirm({ type: "archive" })}>
              <Archive aria-hidden="true" />
              <span>Archive</span>
            </button>
          ) : (
            <button type="button" className="secondary-button" onClick={() => setConfirm({ type: "restore" })}>
              <ArchiveRestore aria-hidden="true" />
              <span>Restore</span>
            </button>
          )}
          <button type="button" className="secondary-button danger-text" onClick={() => setConfirm({ type: "delete" })}>
            <Trash2 aria-hidden="true" />
            <span>Delete</span>
          </button>
        </div>
      </div>

      {notice && <p className="notice" role="status">{notice}</p>}
      {error && <p className="form-error mb-3" role="alert">{error}</p>}

      {/* Classroom Tabs */}
      <div className="filter-row mb-5" role="tablist" aria-label="Classroom sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "overview"}
          className={activeTab === "overview" ? "active" : ""}
          onClick={() => {
            params.delete("tab");
            setParams(params, { replace: true });
          }}
        >
          Overview & Students
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "materials"}
          className={activeTab === "materials" ? "active" : ""}
          onClick={() => {
            params.set("tab", "materials");
            setParams(params, { replace: true });
          }}
        >
          Learning Materials
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "quizzes"}
          className={activeTab === "quizzes" ? "active" : ""}
          onClick={() => {
            params.set("tab", "quizzes");
            setParams(params, { replace: true });
          }}
        >
          Quizzes & Assignments
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "performance"}
          className={activeTab === "performance" ? "active" : ""}
          onClick={() => {
            params.set("tab", "performance");
            setParams(params, { replace: true });
          }}
        >
          Student Performance
        </button>
      </div>

      {activeTab === "materials" ? (
        <ClassroomMaterialsSection classroomId={classroom.id} canManage />
      ) : activeTab === "quizzes" ? (
        <ClassroomQuizzesSection classroomId={classroom.id} />
      ) : activeTab === "performance" ? (
        <TeacherPerformanceView fixedClassroomId={classroom.id} />
      ) : (
        <>

      {/* Overview & Join Code */}
      <div className="grid gap-4 md:grid-cols-3 mb-6">
        <section className="study-result mt-0 md:col-span-2">
          <h2 className="mt-0">Classroom Overview</h2>
          <p className="text-sm text-slate-700 whitespace-pre-wrap">
            {classroom.description || "No description provided for this classroom."}
          </p>
          <p className="storage-note mb-0">
            Created on {formatDate(classroom.created_at)} · {classroom.students_count}{" "}
            {classroom.students_count === 1 ? "enrolled student" : "enrolled students"}
          </p>
        </section>

        <section className="study-result mt-0" aria-label="Classroom join code">
          <h2 className="mt-0">Join Code</h2>
          <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-violet-50 border border-violet-100">
            <span className="text-xl font-mono font-bold tracking-wider text-violet-900">
              {classroom.join_code}
            </span>
            <button type="button" className="secondary-button" onClick={() => void handleCopy()}>
              {copied ? <Check className="text-emerald-600" aria-hidden="true" /> : <Copy aria-hidden="true" />}
              <span>{copied ? "Copied!" : "Copy"}</span>
            </button>
          </div>
          <p className="text-xs mt-2 mb-3 text-slate-600">
            Status:{" "}
            <strong className={classroom.join_code_enabled && classroom.status === "active" ? "text-emerald-700" : "text-rose-700"}>
              {classroom.status === "archived"
                ? "Inactive (Archived)"
                : classroom.join_code_enabled
                ? "Active · Students can join"
                : "Disabled"}
            </strong>
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="secondary-button"
              onClick={() => setConfirm({ type: "regenerate" })}
            >
              <RefreshCw aria-hidden="true" />
              <span>Regenerate</span>
            </button>
            {classroom.join_code_enabled && (
              <button
                type="button"
                className="secondary-button danger-text"
                onClick={() => setConfirm({ type: "disable" })}
              >
                <ShieldOff aria-hidden="true" />
                <span>Disable</span>
              </button>
            )}
          </div>
        </section>
      </div>

      {/* Enrolled Students */}
      <section className="study-result mt-0 mb-6" aria-label="Enrolled students">
        <div className="section-heading">
          <h2 className="flex items-center gap-2">
            <Users className="w-5 h-5 text-violet-600" aria-hidden="true" />
            <span>Enrolled Students ({students.length})</span>
          </h2>
        </div>

        {students.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-violet-100 text-slate-500 text-xs uppercase">
                  <th className="py-2.5 pr-4 font-semibold">Student</th>
                  <th className="py-2.5 pr-4 font-semibold">Email</th>
                  <th className="py-2.5 pr-4 font-semibold">Enrolled</th>
                  <th className="py-2.5 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody>
                {students.map((student) => (
                  <tr key={student.id} className="border-b border-slate-100 last:border-0">
                    <td className="py-3 pr-4 font-semibold text-slate-900">{student.name}</td>
                    <td className="py-3 pr-4 text-slate-600">{student.email}</td>
                    <td className="py-3 pr-4 text-slate-500">{formatDate(student.enrolled_at)}</td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setConfirm({ type: "remove-student", student })}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-rose-700 hover:bg-rose-50 bg-transparent border border-rose-200 cursor-pointer"
                      >
                        <UserMinus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Remove</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state py-6">
            <Users aria-hidden="true" />
            <h3>No students enrolled yet</h3>
            <p className="text-sm text-slate-500">Share the join code <strong>{classroom.join_code}</strong> with your students so they can join.</p>
          </div>
        )}
      </section>

      {/* Materials & Assignments Sections */}
      <div className="grid gap-4 md:grid-cols-2">
        <section className="study-result mt-0" aria-label="Classroom materials">
          <div className="section-heading">
            <h2 className="flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-violet-600" aria-hidden="true" />
              <span>Classroom Materials</span>
            </h2>
            <button
              type="button"
              className="text-violet-700 font-semibold text-xs bg-transparent border-0 p-0 cursor-pointer"
              onClick={() => {
                params.set("tab", "materials");
                setParams(params, { replace: true });
              }}
            >
              Open Materials Tab
            </button>
          </div>
          <p className="storage-note mb-0">
            Upload and organize PDF, PPTX, and TXT review materials for your students.
          </p>
        </section>

        <section className="study-result mt-0" aria-label="Classroom assignments">
          <div className="section-heading">
            <h2 className="flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-violet-600" aria-hidden="true" />
              <span>Assignments & Quizzes ({assignments.length})</span>
            </h2>
            <button
              type="button"
              className="text-violet-700 font-semibold text-xs bg-transparent border-0 p-0 cursor-pointer"
              onClick={() => {
                params.set("tab", "quizzes");
                setParams(params, { replace: true });
              }}
            >
              Open Quizzes Tab
            </button>
          </div>
          {assignments.length > 0 ? (
            <ul className="activity-list">
              {assignments.map((a) => (
                <li key={a.id}>
                  <strong className="text-sm">{a.title}</strong>
                  <time>{a.status}{a.due_at ? ` · Due ${formatDate(a.due_at)}` : ""}</time>
                </li>
              ))}
            </ul>
          ) : (
            <p className="storage-note mb-0">No assignments created for this classroom yet.</p>
          )}
        </section>
      </div>
        </>
      )}

      {/* Edit Modal */}
      {editOpen && (
        <Modal title="Edit Classroom" onClose={() => !saving && setEditOpen(false)}>
          <form className="standard-form" onSubmit={(e) => void handleSaveEdit(e)} noValidate>
            {editError && <p className="form-error" role="alert">{editError}</p>}
            <label>
              Classroom name *
              <input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} disabled={saving} />
            </label>
            <label>
              Subject *
              <input required maxLength={100} value={subject} onChange={(e) => setSubject(e.target.value)} disabled={saving} />
            </label>
            <label>
              Section or grade level (optional)
              <input maxLength={60} value={section} onChange={(e) => setSection(e.target.value)} disabled={saving} />
            </label>
            <label>
              Description (optional)
              <textarea rows={3} maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} disabled={saving} />
            </label>
            <div className="dialog-actions">
              <button type="submit" className="primary-button" disabled={saving}>
                {saving ? "Saving..." : "Save changes"}
              </button>
              <button type="button" className="secondary-button" disabled={saving} onClick={() => setEditOpen(false)}>
                Cancel
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Confirmation Modal */}
      {confirm && (
        <Modal
          title={
            confirm.type === "delete"
              ? "Delete Classroom?"
              : confirm.type === "archive"
              ? "Archive Classroom?"
              : confirm.type === "restore"
              ? "Restore Classroom?"
              : confirm.type === "regenerate"
              ? "Regenerate Join Code?"
              : confirm.type === "disable"
              ? "Disable Join Code?"
              : "Remove Student?"
          }
          onClose={() => !busy && setConfirm(null)}
        >
          <p className="text-sm text-slate-600">
            {confirm.type === "delete"
              ? `Delete "${classroom.name}"? Students will lose access to this classroom.`
              : confirm.type === "archive"
              ? `Archive "${classroom.name}"? New student enrollments will be paused.`
              : confirm.type === "restore"
              ? `Restore "${classroom.name}" to active classrooms?`
              : confirm.type === "regenerate"
              ? "Generating a new join code will invalidate the previous code and re-enable joining."
              : confirm.type === "disable"
              ? "Disabling the join code prevents new students from joining until you regenerate a code."
              : confirm.type === "remove-student"
              ? `Remove ${confirm.student.name} (${confirm.student.email}) from "${classroom.name}"?`
              : null}
          </p>
          <div className="dialog-actions">
            <button type="button" className="primary-button" disabled={busy} onClick={() => void runConfirm()}>
              {busy ? "Processing..." : "Confirm"}
            </button>
            <button type="button" className="secondary-button" disabled={busy} onClick={() => setConfirm(null)}>
              Cancel
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
