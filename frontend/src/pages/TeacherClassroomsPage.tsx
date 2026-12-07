import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Archive,
  ArchiveRestore,
  Check,
  Copy,
  Eye,
  FolderPlus,
  GraduationCap,
  Pencil,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { Modal } from "../components/Modal";
import { ApiError } from "../services/api";
import {
  archiveTeacherClassroom,
  createTeacherClassroom,
  deleteTeacherClassroom,
  listTeacherClassrooms,
  restoreTeacherClassroom,
  updateTeacherClassroom,
} from "../services/teacherClassrooms";
import type { ClassroomFormInput, TeacherClassroom } from "../types/teacherClassroom";

type StatusFilter = "active" | "archived" | "all";

export function TeacherClassroomsPage() {
  const [params, setParams] = useSearchParams();
  const [classrooms, setClassrooms] = useState<TeacherClassroom[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("active");
  const [search, setSearch] = useState("");
  const [copiedId, setCopiedId] = useState<number | null>(null);

  // Create / Edit modal state
  const [formOpen, setFormOpen] = useState(params.get("create") === "1");
  const [editing, setEditing] = useState<TeacherClassroom | null>(null);
  const [name, setName] = useState("");
  const [subject, setSubject] = useState("");
  const [section, setSection] = useState("");
  const [description, setDescription] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  // Confirmation modal state
  const [confirmAction, setConfirmAction] = useState<{
    type: "archive" | "restore" | "delete";
    classroom: TeacherClassroom;
  } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const loadClassrooms = useCallback(async (filter: StatusFilter, searchText: string) => {
    setLoading(true);
    setError("");
    try {
      const res = await listTeacherClassrooms({ status: filter, search: searchText });
      setClassrooms(res.classrooms);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load classrooms.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadClassrooms(statusFilter, search);
    }, search ? 200 : 0);
    return () => window.clearTimeout(timer);
  }, [statusFilter, search, loadClassrooms]);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setSubject("");
    setSection("");
    setDescription("");
    setFormError("");
    setFormOpen(true);
  };

  const openEdit = (classroom: TeacherClassroom) => {
    setEditing(classroom);
    setName(classroom.name);
    setSubject(classroom.subject);
    setSection(classroom.section ?? "");
    setDescription(classroom.description ?? "");
    setFormError("");
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditing(null);
    setFormError("");
    if (params.get("create") === "1") {
      params.delete("create");
      setParams(params, { replace: true });
    }
  };

  const firstError = (err: unknown, fallback: string) => {
    if (err instanceof ApiError) {
      return Object.values(err.errors).flat()[0] || err.message;
    }
    return err instanceof Error ? err.message : fallback;
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;

    const cleanName = name.trim();
    const cleanSubject = subject.trim();
    if (!cleanName) {
      setFormError("Classroom name is required.");
      return;
    }
    if (!cleanSubject) {
      setFormError("Subject is required.");
      return;
    }

    const payload: ClassroomFormInput = {
      name: cleanName,
      subject: cleanSubject,
      section: section.trim() || null,
      description: description.trim() || null,
    };

    setSaving(true);
    setFormError("");
    try {
      if (editing) {
        const res = await updateTeacherClassroom(editing.id, payload);
        setNotice(res.message || "Classroom updated.");
      } else {
        const res = await createTeacherClassroom(payload);
        setNotice(res.message || "Classroom created.");
        setStatusFilter("active");
      }
      closeForm();
      await loadClassrooms(editing ? statusFilter : "active", search);
    } catch (err) {
      setFormError(firstError(err, "Could not save classroom."));
    } finally {
      setSaving(false);
    }
  };

  const handleCopyCode = async (classroom: TeacherClassroom) => {
    try {
      await navigator.clipboard.writeText(classroom.join_code);
      setCopiedId(classroom.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === classroom.id ? null : prev)), 2000);
    } catch {
      setError("Could not copy join code to clipboard.");
    }
  };

  const runConfirmAction = async () => {
    if (!confirmAction || actionBusy) return;
    setActionBusy(true);
    setError("");
    try {
      const { type, classroom } = confirmAction;
      if (type === "archive") {
        const res = await archiveTeacherClassroom(classroom.id);
        setNotice(res.message || "Classroom archived.");
      } else if (type === "restore") {
        const res = await restoreTeacherClassroom(classroom.id);
        setNotice(res.message || "Classroom restored.");
      } else {
        await deleteTeacherClassroom(classroom.id);
        setNotice(`Deleted "${classroom.name}".`);
      }
      setConfirmAction(null);
      await loadClassrooms(statusFilter, search);
    } catch (err) {
      setError(firstError(err, "Could not complete action."));
      setConfirmAction(null);
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="page max-w-[1040px]">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-5">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-violet-700 m-0">
            Teacher Portal
          </p>
          <h1 className="m-0 mt-0.5 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Classrooms
          </h1>
          <p className="text-sm text-slate-500 mt-1 mb-0">
            Create classes, share join codes, upload materials, and track student progress.
          </p>
        </div>
        <button
          type="button"
          className="primary-button w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 shrink-0"
          onClick={openCreate}
        >
          <FolderPlus className="w-4 h-4" aria-hidden="true" />
          <span>Create Classroom</span>
        </button>
      </header>

      {notice && <p className="notice" role="status">{notice}</p>}
      {error && <p className="form-error mb-3" role="alert">{error}</p>}

      {/* Search & Status Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div className="relative flex-1 min-w-0 sm:max-w-md">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, subject, section, or code…"
            aria-label="Search classrooms"
            className="w-full min-h-[44px] pl-10 pr-10 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
          />
          {search && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setSearch("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-slate-400 hover:text-slate-700 bg-transparent border-0 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div
          className="grid grid-cols-3 sm:inline-flex gap-1 p-1 rounded-xl bg-violet-50/90 border border-violet-100 shrink-0"
          role="group"
          aria-label="Filter classrooms by status"
        >
          {(["active", "archived", "all"] as StatusFilter[]).map((status) => {
            const isActive = statusFilter === status;
            return (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold border-0 cursor-pointer transition ${
                  isActive
                    ? "bg-violet-600 text-white shadow-sm"
                    : "bg-transparent text-slate-600 hover:text-violet-700 hover:bg-white/70"
                }`}
              >
                {status === "active" ? "Active" : status === "archived" ? "Archived" : "All"}
              </button>
            );
          })}
        </div>
      </div>

      {/* Classroom List */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-48 rounded-2xl bg-violet-50 animate-pulse border border-violet-100" />
          ))}
        </div>
      ) : classrooms.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {classrooms.map((classroom) => (
            <article
              key={classroom.id}
              className="min-w-0 p-4 sm:p-5 rounded-2xl border border-violet-100 bg-white shadow-sm hover:border-violet-200 transition flex flex-col justify-between gap-4"
            >
              <div className="min-w-0">
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <div className="min-w-0 flex-1">
                    <span className="inline-block text-xs font-semibold text-violet-700 break-words max-w-full">
                      {classroom.subject}
                      {classroom.section ? ` · ${classroom.section}` : ""}
                    </span>
                    <h2 className="m-0 mt-0.5 text-base font-bold text-slate-900 break-words">
                      {classroom.name}
                    </h2>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                      classroom.status === "archived"
                        ? "bg-slate-100 text-slate-600"
                        : "bg-emerald-100 text-emerald-700"
                    }`}
                  >
                    {classroom.status === "archived" ? "Archived" : "Active"}
                  </span>
                </div>

                {classroom.description && (
                  <p className="m-0 mt-2 text-xs text-slate-500 line-clamp-2 leading-relaxed">
                    {classroom.description}
                  </p>
                )}

                <div className="mt-3 flex items-center justify-between gap-2 p-2 rounded-xl bg-violet-50/70 border border-violet-100">
                  <div className="min-w-0 text-xs font-mono font-bold text-violet-900 truncate">
                    {classroom.join_code}
                    {!classroom.join_code_enabled && (
                      <span className="ml-1.5 text-rose-600 font-sans font-semibold">(Disabled)</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyCode(classroom)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-violet-200 bg-white text-xs font-semibold text-violet-700 cursor-pointer hover:bg-violet-50 shrink-0"
                    aria-label={`Copy join code for ${classroom.name}`}
                  >
                    {copiedId === classroom.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedId === classroom.id ? "Copied" : "Copy"}</span>
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
                  <Users className="w-4 h-4 text-violet-600" aria-hidden="true" />
                  <span>
                    {classroom.students_count} {classroom.students_count === 1 ? "student" : "students"}
                  </span>
                </span>

                <div className="flex items-center gap-1">
                  <Link
                    to={`/teacher/classrooms/${classroom.id}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-violet-700 bg-violet-50/60 hover:bg-violet-100 no-underline"
                  >
                    <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Open</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => openEdit(classroom)}
                    className="p-2 rounded-lg text-slate-500 hover:text-violet-700 hover:bg-violet-50 bg-transparent border-0 cursor-pointer"
                    aria-label={`Edit ${classroom.name}`}
                    title="Edit"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  {classroom.status === "active" ? (
                    <button
                      type="button"
                      onClick={() => setConfirmAction({ type: "archive", classroom })}
                      className="p-2 rounded-lg text-slate-500 hover:text-amber-700 hover:bg-amber-50 bg-transparent border-0 cursor-pointer"
                      aria-label={`Archive ${classroom.name}`}
                      title="Archive"
                    >
                      <Archive className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmAction({ type: "restore", classroom })}
                      className="p-2 rounded-lg text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 bg-transparent border-0 cursor-pointer"
                      aria-label={`Restore ${classroom.name}`}
                      title="Restore"
                    >
                      <ArchiveRestore className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setConfirmAction({ type: "delete", classroom })}
                    className="p-2 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 bg-transparent border-0 cursor-pointer"
                    aria-label={`Delete ${classroom.name}`}
                    title="Delete"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-violet-100 bg-white p-8 sm:p-10 text-center shadow-sm">
          <GraduationCap className="w-10 h-10 text-violet-500 mx-auto mb-3" aria-hidden="true" />
          <h2 className="text-lg font-bold text-slate-900 m-0">No classrooms found</h2>
          <p className="text-sm text-slate-500 max-w-md mx-auto mt-1.5 mb-5">
            {search
              ? "Try a different search term or clear your status filter."
              : statusFilter === "archived"
              ? "You have no archived classrooms."
              : "Create your first classroom to get a unique join code for your students."}
          </p>
          {statusFilter !== "archived" && !search && (
            <button
              type="button"
              className="primary-button w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2"
              onClick={openCreate}
            >
              <FolderPlus className="w-4 h-4" aria-hidden="true" />
              <span>Create Classroom</span>
            </button>
          )}
        </div>
      )}

      {/* Create / Edit Classroom Modal */}
      {formOpen && (
        <Modal title={editing ? "Edit Classroom" : "Create Classroom"} onClose={closeForm}>
          <form className="standard-form" onSubmit={(e) => void handleSubmit(e)} noValidate>
            {formError && <p className="form-error" role="alert">{formError}</p>}
            <label>
              Classroom name *
              <input
                required
                maxLength={120}
                placeholder="e.g., Biology 101"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={saving}
              />
            </label>
            <label>
              Subject *
              <input
                required
                maxLength={100}
                placeholder="e.g., Biology"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                disabled={saving}
              />
            </label>
            <label>
              Section or grade level (optional)
              <input
                maxLength={60}
                placeholder="e.g., Grade 10 · Section A"
                value={section}
                onChange={(e) => setSection(e.target.value)}
                disabled={saving}
              />
            </label>
            <label>
              Description (optional)
              <textarea
                rows={3}
                maxLength={1000}
                placeholder="Brief overview of this class..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={saving}
              />
            </label>
            <div className="dialog-actions">
              <button type="submit" className="primary-button" disabled={saving}>
                {saving ? "Saving..." : editing ? "Save changes" : "Create classroom"}
              </button>
              <button type="button" className="secondary-button" disabled={saving} onClick={closeForm}>
                Cancel
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Confirm Archive / Restore / Delete Modal */}
      {confirmAction && (
        <Modal
          title={
            confirmAction.type === "delete"
              ? "Delete Classroom?"
              : confirmAction.type === "archive"
              ? "Archive Classroom?"
              : "Restore Classroom?"
          }
          onClose={() => !actionBusy && setConfirmAction(null)}
        >
          <p className="text-sm text-slate-600">
            {confirmAction.type === "delete"
              ? `Are you sure you want to delete "${confirmAction.classroom.name}"? Students will no longer be able to access it.`
              : confirmAction.type === "archive"
              ? `Archive "${confirmAction.classroom.name}"? It will be hidden from active classrooms and new student joins will be paused.`
              : `Restore "${confirmAction.classroom.name}" back to active classrooms?`}
          </p>
          <div className="dialog-actions">
            <button
              type="button"
              className="primary-button"
              disabled={actionBusy}
              onClick={() => void runConfirmAction()}
            >
              {actionBusy
                ? "Processing..."
                : confirmAction.type === "delete"
                ? "Delete Classroom"
                : confirmAction.type === "archive"
                ? "Archive"
                : "Restore"}
            </button>
            <button
              type="button"
              className="secondary-button"
              disabled={actionBusy}
              onClick={() => setConfirmAction(null)}
            >
              Cancel
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
