import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { toast } from "../services/toast";
import {
  BookOpen,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  FileUp,
  Pencil,
  Search,
  Trash2,
} from "lucide-react";
import { Modal } from "./Modal";
import { ApiError } from "../services/api";
import {
  deleteClassroomMaterial,
  downloadClassroomMaterial,
  getClassroomMaterial,
  listClassroomMaterials,
  updateClassroomMaterial,
  uploadClassroomMaterial,
} from "../services/classroomMaterials";
import type { ClassroomMaterial, ClassroomMaterialFileType } from "../types/classroomMaterial";

const ALLOWED_EXTENSIONS = ["pdf", "pptx", "docx", "txt"];
const MAX_FILE_BYTES = 20 * 1024 * 1024;

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function fileBadge(type: ClassroomMaterialFileType) {
  switch (type) {
    case "pdf":
      return { label: "PDF", className: "bg-rose-100 text-rose-700", Icon: FileText };
    case "pptx":
      return { label: "PPTX", className: "bg-amber-100 text-amber-800", Icon: FileSpreadsheet };
    case "docx":
      return { label: "DOCX", className: "bg-indigo-100 text-indigo-700", Icon: FileText };
    default:
      return { label: "TXT", className: "bg-blue-100 text-blue-700", Icon: FileText };
  }
}

export function ClassroomMaterialsSection({
  classroomId,
  canManage = false,
}: {
  classroomId: number;
  canManage?: boolean;
}) {
  const [materials, setMaterials] = useState<ClassroomMaterial[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<ClassroomMaterialFileType | "">("");

  // Upload state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showUpload, setShowUpload] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState("");

  // Preview / Edit / Delete state
  const [detailMaterial, setDetailMaterial] = useState<ClassroomMaterial | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [editing, setEditing] = useState<ClassroomMaterial | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState("");
  const [deleting, setDeleting] = useState<ClassroomMaterial | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);

  const loadMaterials = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await listClassroomMaterials(classroomId, {
        search,
        type: typeFilter,
      });
      setMaterials(res.materials);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load learning materials.");
    } finally {
      setLoading(false);
    }
  }, [classroomId, search, typeFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadMaterials();
    }, search ? 200 : 0);
    return () => window.clearTimeout(timer);
  }, [loadMaterials, search]);

  const firstError = (err: unknown, fallback: string) => {
    if (err instanceof ApiError) {
      return Object.values(err.errors).flat()[0] || err.message;
    }
    return err instanceof Error ? err.message : fallback;
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    setUploadError("");
    const file = event.target.files?.[0];
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      setUploadError("Unsupported file format. Please upload a PDF, PPTX, DOCX, or TXT file.");
      event.target.value = "";
      setSelectedFile(null);
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setUploadError("File size must not exceed 20 MB.");
      event.target.value = "";
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, ""));
    }
  };

  const handleUploadSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (uploading) return;
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setUploadError("Material title is required.");
      return;
    }
    if (!selectedFile) {
      setUploadError("Please select a PDF, PPTX, DOCX, or TXT file.");
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    setUploadError("");
    setNotice("");
    try {
      const res = await uploadClassroomMaterial(
        classroomId,
        {
          title: cleanTitle,
          description: description.trim() || null,
          file: selectedFile,
        },
        setUploadProgress
      );
      const noticeMsg = res.message || "Material uploaded.";
      setNotice(noticeMsg);
      toast.success(noticeMsg);
      setTitle("");
      setDescription("");
      setSelectedFile(null);
      setUploadProgress(0);
      setShowUpload(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
      await loadMaterials();
    } catch (err) {
      const errMsg = firstError(err, "Could not upload learning material.");
      setUploadError(errMsg);
      toast.error(errMsg);
    } finally {
      setUploading(false);
    }
  };

  const openDetail = async (material: ClassroomMaterial) => {
    setDetailMaterial(material);
    setDetailLoading(true);
    try {
      const res = await getClassroomMaterial(material.id);
      setDetailMaterial(res.material);
    } catch (err) {
      setError(firstError(err, "Could not load material details."));
    } finally {
      setDetailLoading(false);
    }
  };

  const handleDownload = async (material: ClassroomMaterial) => {
    if (downloadingId === material.id) return;
    setDownloadingId(material.id);
    setError("");
    try {
      await downloadClassroomMaterial(material.id, material.original_filename);
    } catch (err) {
      const errMsg = firstError(err, "Could not download file.");
      setError(errMsg);
      toast.error(errMsg);
    } finally {
      setDownloadingId(null);
    }
  };

  const openEdit = (material: ClassroomMaterial) => {
    setEditing(material);
    setEditTitle(material.title);
    setEditDescription(material.description ?? "");
    setEditError("");
  };

  const handleEditSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!editing || editBusy) return;
    const cleanTitle = editTitle.trim();
    if (!cleanTitle) {
      setEditError("Material title is required.");
      return;
    }
    setEditBusy(true);
    setEditError("");
    try {
      const res = await updateClassroomMaterial(editing.id, {
        title: cleanTitle,
        description: editDescription.trim() || null,
      });
      setMaterials((prev) => prev.map((m) => (m.id === editing.id ? res.material : m)));
      setEditing(null);
      const noticeMsg = res.message || "Material updated.";
      setNotice(noticeMsg);
      toast.success(noticeMsg);
    } catch (err) {
      const errMsg = firstError(err, "Could not update material.");
      setEditError(errMsg);
      toast.error(errMsg);
    } finally {
      setEditBusy(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleting || deleteBusy) return;
    setDeleteBusy(true);
    setError("");
    try {
      await deleteClassroomMaterial(deleting.id);
      setMaterials((prev) => prev.filter((m) => m.id !== deleting.id));
      const noticeMsg = `Deleted "${deleting.title}".`;
      setNotice(noticeMsg);
      toast.success(noticeMsg);
      setDeleting(null);
    } catch (err) {
      const errMsg = firstError(err, "Could not delete material.");
      setError(errMsg);
      toast.error(errMsg);
      setDeleting(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <section className="rounded-2xl border border-violet-100 bg-white p-4 sm:p-5 shadow-sm" aria-label="Classroom learning materials">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h2 className="flex items-center gap-2 m-0 text-base font-bold text-slate-900">
          <BookOpen className="w-5 h-5 text-violet-600 shrink-0" aria-hidden="true" />
          <span>Learning Materials ({materials.length})</span>
        </h2>
        {canManage && (
          <button
            type="button"
            className="primary-button w-full sm:w-auto min-h-[40px] inline-flex items-center justify-center gap-2"
            onClick={() => {
              setShowUpload((prev) => !prev);
              setUploadError("");
            }}
          >
            <FileUp className="w-4 h-4" aria-hidden="true" />
            <span>{showUpload ? "Close Upload" : "Upload Material"}</span>
          </button>
        )}
      </div>

      {notice && <p className="notice mt-3" role="status">{notice}</p>}
      {error && <p className="form-error mt-3" role="alert">{error}</p>}

      {/* Upload Form */}
      {canManage && showUpload && (
        <form
          className="standard-form mt-4 mb-6 p-4 rounded-2xl border border-violet-100 bg-violet-50/40"
          onSubmit={(e) => void handleUploadSubmit(e)}
          noValidate
        >
          <h3 className="m-0 text-base font-bold text-slate-900">Upload Learning Material</h3>
          {uploadError && <p className="form-error m-0" role="alert">{uploadError}</p>}

          <label>
            File (PDF, PPTX, DOCX, or TXT · Max 20 MB) *
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.pptx,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
              onChange={handleFileChange}
              disabled={uploading}
            />
          </label>

          <label>
            Title *
            <input
              required
              maxLength={200}
              placeholder="e.g., Chapter 3 Lecture Slides"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={uploading}
            />
          </label>

          <label>
            Description (optional)
            <textarea
              rows={2}
              maxLength={2000}
              placeholder="Topics covered or study instructions..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={uploading}
            />
          </label>

          {uploading && (
            <div aria-live="polite">
              <div className="progress-track">
                <span style={{ width: `${uploadProgress}%` }} />
              </div>
              <small className="block mt-1 text-xs text-violet-700 font-medium">
                Uploading… {uploadProgress}%
              </small>
            </div>
          )}

          <div className="dialog-actions mt-0">
            <button type="submit" className="primary-button compact" disabled={uploading}>
              {uploading ? "Uploading..." : "Upload Material"}
            </button>
            <button
              type="button"
              className="secondary-button"
              disabled={uploading}
              onClick={() => setShowUpload(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Search & Format Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 my-4">
        <div className="relative flex-1 min-w-0 sm:max-w-sm">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search materials…"
            aria-label="Search learning materials"
            className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-violet-500"
          />
        </div>
        <div
          className="flex flex-wrap items-center gap-1 w-full sm:w-auto p-1 rounded-xl bg-violet-50/90 border border-violet-100 shrink-0"
          role="group"
          aria-label="Filter by file type"
        >
          {([
            { value: "", label: "All" },
            { value: "pdf", label: "PDF" },
            { value: "pptx", label: "PPTX" },
            { value: "docx", label: "DOCX" },
            { value: "txt", label: "TXT" },
          ] as { value: ClassroomMaterialFileType | ""; label: string }[]).map((item) => {
            const isActive = typeFilter === item.value;
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => setTypeFilter(item.value)}
                className={`flex-auto sm:flex-initial min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-semibold border-0 cursor-pointer transition ${
                  isActive
                    ? "bg-violet-600 text-white shadow-sm"
                    : "bg-transparent text-slate-600 hover:text-violet-700 hover:bg-white/70"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Material List */}
      {loading ? (
        <div className="space-y-3" aria-hidden="true">
          <div className="h-20 rounded-xl bg-violet-50 animate-pulse" />
          <div className="h-20 rounded-xl bg-violet-50 animate-pulse" />
        </div>
      ) : materials.length > 0 ? (
        <div className="grid gap-3">
          {materials.map((material) => {
            const badge = fileBadge(material.file_type);
            const Icon = badge.Icon;
            return (
              <article
                key={material.id}
                className="p-4 rounded-xl border border-violet-100 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${badge.className}`}>
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="m-0 text-sm font-bold text-slate-900 break-words">{material.title}</h3>
                      <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold shrink-0 ${badge.className}`}>
                        {badge.label}
                      </span>
                    </div>
                    {material.description && (
                      <p className="m-0 mt-1 text-xs text-slate-600 line-clamp-2 break-words">{material.description}</p>
                    )}
                    <p className="m-0 mt-1 text-xs text-slate-500 break-all sm:break-words">
                      {material.original_filename} · {formatFileSize(material.file_size)} · Uploaded {formatDate(material.created_at)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100">
                  <button
                    type="button"
                    onClick={() => void openDetail(material)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[38px] rounded-lg text-xs font-semibold text-violet-700 hover:bg-violet-50 bg-transparent border border-violet-200 cursor-pointer flex-1 sm:flex-initial"
                  >
                    <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Details</span>
                  </button>
                  <button
                    type="button"
                    disabled={downloadingId === material.id}
                    onClick={() => void handleDownload(material)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[38px] rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 bg-transparent border border-slate-200 cursor-pointer flex-1 sm:flex-initial"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{downloadingId === material.id ? "..." : "Download"}</span>
                  </button>
                  {canManage && (
                    <>
                      <button
                        type="button"
                        onClick={() => openEdit(material)}
                        aria-label={`Edit ${material.title}`}
                        className="p-2 min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-violet-700 hover:bg-violet-50 bg-transparent border-0 cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleting(material)}
                        aria-label={`Delete ${material.title}`}
                        className="p-2 min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 bg-transparent border-0 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="empty-state py-8">
          <BookOpen aria-hidden="true" />
          <h3>No learning materials yet</h3>
          <p className="text-sm text-slate-500">
            {canManage
              ? "Upload PDF, PPTX, or TXT review materials for your students."
              : "Your teacher has not shared any materials in this classroom yet."}
          </p>
        </div>
      )}

      {/* Material Details Modal */}
      {detailMaterial && (
        <Modal title={detailMaterial.title} onClose={() => setDetailMaterial(null)}>
          <div className="space-y-3 text-sm">
            <div className="flex flex-wrap gap-2 text-xs text-slate-600">
              <span className="px-2 py-0.5 rounded bg-violet-100 text-violet-800 font-semibold uppercase">
                {detailMaterial.file_type}
              </span>
              <span>{formatFileSize(detailMaterial.file_size)}</span>
              <span>· Uploaded {formatDate(detailMaterial.created_at)}</span>
              <span>· By {detailMaterial.uploader_name}</span>
            </div>
            {detailMaterial.description && (
              <p className="text-slate-700 whitespace-pre-wrap">{detailMaterial.description}</p>
            )}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
              <strong>File:</strong> {detailMaterial.original_filename}
            </div>
            {detailLoading ? (
              <p className="storage-note">Loading preview…</p>
            ) : detailMaterial.text_preview ? (
              <div>
                <strong className="block text-xs text-slate-500 mb-1">Extracted Text Preview (AI-ready)</strong>
                <pre className="p-3 rounded-xl bg-violet-50/50 border border-violet-100 text-xs text-slate-700 whitespace-pre-wrap max-h-48 overflow-y-auto font-sans">
                  {detailMaterial.text_preview}
                </pre>
              </div>
            ) : null}
            <div className="dialog-actions">
              <button
                type="button"
                className="primary-button compact"
                onClick={() => void handleDownload(detailMaterial)}
              >
                <Download aria-hidden="true" />
                <span>Download File</span>
              </button>
              <button type="button" className="secondary-button" onClick={() => setDetailMaterial(null)}>
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Edit Material Modal */}
      {editing && (
        <Modal title="Edit Material" onClose={() => !editBusy && setEditing(null)}>
          <form className="standard-form" onSubmit={(e) => void handleEditSubmit(e)} noValidate>
            {editError && <p className="form-error" role="alert">{editError}</p>}
            <label>
              Title *
              <input
                required
                maxLength={200}
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                disabled={editBusy}
              />
            </label>
            <label>
              Description (optional)
              <textarea
                rows={3}
                maxLength={2000}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                disabled={editBusy}
              />
            </label>
            <div className="dialog-actions">
              <button type="submit" className="primary-button" disabled={editBusy}>
                {editBusy ? "Saving..." : "Save changes"}
              </button>
              <button type="button" className="secondary-button" disabled={editBusy} onClick={() => setEditing(null)}>
                Cancel
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Delete Confirmation Modal */}
      {deleting && (
        <Modal title="Delete Material?" onClose={() => !deleteBusy && setDeleting(null)}>
          <p className="text-sm text-slate-600">
            Delete <strong>{deleting.title}</strong> ({deleting.original_filename})? This permanently removes the file from storage.
          </p>
          <div className="dialog-actions">
            <button
              type="button"
              className="primary-button"
              disabled={deleteBusy}
              onClick={() => void handleDeleteConfirm()}
            >
              {deleteBusy ? "Deleting..." : "Delete Material"}
            </button>
            <button type="button" className="secondary-button" disabled={deleteBusy} onClick={() => setDeleting(null)}>
              Cancel
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
