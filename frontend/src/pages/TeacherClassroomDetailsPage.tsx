import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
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
  Search,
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

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "S";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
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
  const [studentSearch, setStudentSearch] = useState("");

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

  const filteredStudents = useMemo(() => {
    const list = detail?.students ?? [];
    const q = studentSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (s) => s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q)
    );
  }, [detail?.students, studentSearch]);

  if (loading) {
    return (
      <div className="page max-w-[1040px]">
        <div className="h-6 w-36 rounded-lg bg-violet-50 animate-pulse mb-3" />
        <div className="h-36 rounded-2xl bg-violet-50 animate-pulse mb-4" />
        <div className="h-56 rounded-2xl bg-violet-50 animate-pulse" />
      </div>
    );
  }

  if (error && !detail) {
    return (
      <div className="page max-w-[1040px]">
        <Link
          to="/teacher/classrooms"
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-violet-700 hover:text-violet-900 mb-3 no-underline"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to Classrooms</span>
        </Link>
        <div className="rounded-2xl border border-rose-200 bg-white p-5">
          <p className="form-error m-0" role="alert">{error}</p>
        </div>
      </div>
    );
  }

  if (!detail) return null;
  const { classroom, students, assignments } = detail;

  return (
    <div className="page max-w-[1040px]">
      <Link
        to="/teacher/classrooms"
        className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-violet-700 hover:text-violet-900 mb-3 no-underline"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>Back to Classrooms</span>
      </Link>

      {/* Unified Classroom Header */}
      <header className="rounded-2xl border border-violet-100 bg-white p-4 sm:p-6 shadow-sm mb-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-violet-100 text-violet-800 text-xs font-semibold">
                {classroom.subject}
                {classroom.section ? ` · ${classroom.section}` : ""}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                  classroom.status === "archived"
                    ? "bg-slate-100 text-slate-600"
                    : "bg-emerald-100 text-emerald-700"
                }`}
              >
                {classroom.status === "archived" ? "Archived" : "Active"}
              </span>
              <span className="text-xs text-slate-500">
                {classroom.students_count} {classroom.students_count === 1 ? "student" : "students"}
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

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              className="secondary-button flex-1 sm:flex-initial min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 text-xs sm:text-sm"
              onClick={openEdit}
            >
              <Pencil className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Edit</span>
            </button>
            {classroom.status === "active" ? (
              <button
                type="button"
                className="secondary-button flex-1 sm:flex-initial min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 text-xs sm:text-sm"
                onClick={() => setConfirm({ type: "archive" })}
              >
                <Archive className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Archive</span>
              </button>
            ) : (
              <button
                type="button"
                className="secondary-button flex-1 sm:flex-initial min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 text-xs sm:text-sm"
                onClick={() => setConfirm({ type: "restore" })}
              >
                <ArchiveRestore className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Restore</span>
              </button>
            )}
            <button
              type="button"
              className="secondary-button danger-text flex-1 sm:flex-initial min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 text-xs sm:text-sm"
              onClick={() => setConfirm({ type: "delete" })}
            >
              <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Delete</span>
            </button>
          </div>
        </div>
      </header>

      {notice && <p className="notice" role="status">{notice}</p>}
      {error && <p className="form-error mb-3" role="alert">{error}</p>}

      {/* Classroom Tabs */}
      <div
        className="flex flex-wrap sm:inline-flex items-center gap-1.5 w-full sm:w-auto p-1 rounded-xl bg-violet-50/90 border border-violet-100 mb-5"
        role="tablist"
        aria-label="Classroom sections"
      >
        {([
          { id: "overview", label: "Overview", fullLabel: "Overview & Students", count: students.length },
          { id: "materials", label: "Materials", fullLabel: "Learning Materials", count: null },
          { id: "quizzes", label: "Quizzes", fullLabel: "Quizzes & Assignments", count: assignments.length },
          { id: "performance", label: "Performance", fullLabel: "Student Performance", count: null },
        ] as const).map((t) => {
          const isActive = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => {
                if (t.id === "overview") params.delete("tab");
                else params.set("tab", t.id);
                setParams(params, { replace: true });
              }}
              className={`flex-auto sm:flex-initial min-w-0 min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 border-0 cursor-pointer transition ${
                isActive
                  ? "bg-violet-600 text-white shadow-sm"
                  : "bg-transparent text-slate-600 hover:text-violet-700 hover:bg-white/70"
              }`}
            >
              <span className="sm:hidden">{t.label}</span>
              <span className="hidden sm:inline">{t.fullLabel}</span>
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

      {activeTab === "materials" ? (
        <ClassroomMaterialsSection classroomId={classroom.id} canManage />
      ) : activeTab === "quizzes" ? (
        <ClassroomQuizzesSection classroomId={classroom.id} />
      ) : activeTab === "performance" ? (
        <TeacherPerformanceView fixedClassroomId={classroom.id} />
      ) : (
        <div className="space-y-5">
          {/* Overview & Join Code */}
          <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
            <section className="rounded-2xl border border-violet-100 bg-white p-4 sm:p-5 shadow-sm flex flex-col justify-between">
              <div>
                <h2 className="m-0 text-base font-bold text-slate-900">Classroom Overview</h2>
                <p className="text-sm text-slate-700 whitespace-pre-wrap mt-2 mb-3 leading-relaxed">
                  {classroom.description || "No description provided for this classroom."}
                </p>
              </div>
              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                <span>Created on {formatDate(classroom.created_at)}</span>
                <span>
                  <strong className="text-slate-700">{classroom.students_count}</strong>{" "}
                  {classroom.students_count === 1 ? "enrolled student" : "enrolled students"}
                </span>
                <span>
                  <strong className="text-slate-700">{assignments.length}</strong>{" "}
                  {assignments.length === 1 ? "assignment" : "assignments"}
                </span>
              </div>
            </section>

            <section className="rounded-2xl border border-violet-100 bg-white p-4 sm:p-5 shadow-sm" aria-label="Classroom join code">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <h2 className="m-0 text-base font-bold text-slate-900">Join Code</h2>
                <span
                  className={`text-xs font-semibold ${
                    classroom.join_code_enabled && classroom.status === "active"
                      ? "text-emerald-700"
                      : "text-rose-700"
                  }`}
                >
                  {classroom.status === "archived"
                    ? "Archived"
                    : classroom.join_code_enabled
                    ? "Active"
                    : "Disabled"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-violet-50 border border-violet-100">
                <span className="text-lg sm:text-xl font-mono font-bold tracking-wider text-violet-900 truncate">
                  {classroom.join_code}
                </span>
                <button
                  type="button"
                  className="secondary-button min-h-[38px] shrink-0"
                  onClick={() => void handleCopy()}
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-600" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />}
                  <span>{copied ? "Copied!" : "Copy"}</span>
                </button>
              </div>
              <div className="flex flex-wrap gap-2 mt-3">
                <button
                  type="button"
                  className="secondary-button flex-1 min-h-[38px] justify-center"
                  onClick={() => setConfirm({ type: "regenerate" })}
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Regenerate</span>
                </button>
                {classroom.join_code_enabled && (
                  <button
                    type="button"
                    className="secondary-button danger-text flex-1 min-h-[38px] justify-center"
                    onClick={() => setConfirm({ type: "disable" })}
                  >
                    <ShieldOff className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Disable</span>
                  </button>
                )}
              </div>
            </section>
          </div>

          {/* Enrolled Students */}
          <section className="rounded-2xl border border-violet-100 bg-white p-4 sm:p-5 shadow-sm" aria-label="Enrolled students">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
              <h2 className="flex items-center gap-2 m-0 text-base font-bold text-slate-900">
                <Users className="w-5 h-5 text-violet-600" aria-hidden="true" />
                <span>Enrolled Students ({students.length})</span>
              </h2>
              {students.length > 0 && (
                <div className="relative w-full sm:w-64">
                  <Search
                    className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder="Filter students…"
                    aria-label="Filter enrolled students"
                    className="w-full min-h-[38px] pl-9 pr-3 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-violet-500"
                  />
                </div>
              )}
            </div>

            {students.length > 0 ? (
              filteredStudents.length > 0 ? (
                <>
                  {/* Mobile Member Cards */}
                  <div className="md:hidden space-y-2.5">
                    {filteredStudents.map((student) => (
                      <div
                        key={student.id}
                        className="p-3 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-full bg-violet-100 text-violet-800 font-bold text-xs flex items-center justify-center shrink-0">
                            {getInitials(student.name)}
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-sm text-slate-900 truncate">
                              {student.name}
                            </div>
                            <div className="text-xs text-slate-500 truncate">{student.email}</div>
                            <div className="text-[11px] text-slate-400 mt-0.5">
                              Enrolled {formatDate(student.enrolled_at)}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setConfirm({ type: "remove-student", student })}
                          className="shrink-0 inline-flex items-center gap-1 px-2.5 min-h-[36px] rounded-lg text-xs font-semibold text-rose-700 hover:bg-rose-50 bg-transparent border border-rose-200 cursor-pointer"
                          aria-label={`Remove ${student.name}`}
                        >
                          <UserMinus className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Remove</span>
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Desktop Member Table */}
                  <div className="hidden md:block overflow-x-auto">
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
                        {filteredStudents.map((student) => (
                          <tr key={student.id} className="border-b border-slate-100 last:border-0">
                            <td className="py-3 pr-4">
                              <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-full bg-violet-100 text-violet-800 font-bold text-xs flex items-center justify-center shrink-0">
                                  {getInitials(student.name)}
                                </div>
                                <span className="font-semibold text-slate-900">{student.name}</span>
                              </div>
                            </td>
                            <td className="py-3 pr-4 text-slate-600">{student.email}</td>
                            <td className="py-3 pr-4 text-slate-500">{formatDate(student.enrolled_at)}</td>
                            <td className="py-3 text-right">
                              <button
                                type="button"
                                onClick={() => setConfirm({ type: "remove-student", student })}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-rose-700 hover:bg-rose-50 bg-transparent border border-rose-200 cursor-pointer"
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
                </>
              ) : (
                <p className="text-sm text-slate-500 m-0">No students match "{studentSearch}".</p>
              )
            ) : (
              <div className="py-6 text-center">
                <Users className="w-8 h-8 text-violet-400 mx-auto mb-2" aria-hidden="true" />
                <h3 className="text-sm font-bold text-slate-900 m-0">No students enrolled yet</h3>
                <p className="text-xs sm:text-sm text-slate-500 mt-1 mb-0">
                  Share the join code <strong>{classroom.join_code}</strong> with your students so they can join.
                </p>
              </div>
            )}
          </section>

          {/* Materials & Assignments Quick Links */}
          <div className="grid gap-4 md:grid-cols-2">
            <section className="rounded-2xl border border-violet-100 bg-white p-4 sm:p-5 shadow-sm" aria-label="Classroom materials">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h2 className="flex items-center gap-2 m-0 text-base font-bold text-slate-900">
                  <BookOpen className="w-4 h-4 text-violet-600" aria-hidden="true" />
                  <span>Classroom Materials</span>
                </h2>
                <button
                  type="button"
                  className="text-violet-700 hover:text-violet-900 font-semibold text-xs bg-transparent border-0 p-0 cursor-pointer"
                  onClick={() => {
                    params.set("tab", "materials");
                    setParams(params, { replace: true });
                  }}
                >
                  Open Materials
                </button>
              </div>
              <p className="text-sm text-slate-500 m-0">
                Upload and organize PDF, PPTX, DOCX, and TXT review materials for your students.
              </p>
            </section>

            <section className="rounded-2xl border border-violet-100 bg-white p-4 sm:p-5 shadow-sm" aria-label="Classroom assignments">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h2 className="flex items-center gap-2 m-0 text-base font-bold text-slate-900">
                  <ClipboardList className="w-4 h-4 text-violet-600" aria-hidden="true" />
                  <span>Assignments & Quizzes ({assignments.length})</span>
                </h2>
                <button
                  type="button"
                  className="text-violet-700 hover:text-violet-900 font-semibold text-xs bg-transparent border-0 p-0 cursor-pointer"
                  onClick={() => {
                    params.set("tab", "quizzes");
                    setParams(params, { replace: true });
                  }}
                >
                  Open Quizzes
                </button>
              </div>
              {assignments.length > 0 ? (
                <ul className="list-none m-0 p-0 divide-y divide-slate-100">
                  {assignments.map((a) => (
                    <li key={a.id} className="py-2 first:pt-0 last:pb-0">
                      <strong className="block text-sm font-semibold text-slate-900 truncate">{a.title}</strong>
                      <time className="block text-xs text-slate-500 mt-0.5">
                        {a.status}{a.due_at ? ` · Due ${formatDate(a.due_at)}` : ""}
                      </time>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-500 m-0">No assignments created for this classroom yet.</p>
              )}
            </section>
          </div>
        </div>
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
