import { ActionIcon } from "../components/ActionIcon";
import { FileText, BookOpen, Upload, ChevronLeft, ChevronRight, ArrowRight, FolderOpen, Pencil } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { MaterialEditor, MaterialReader, SubjectManager } from "../components/StudyLibrary";
import { Modal } from "../components/Modal";
import { useWorkspace } from "../hooks/useWorkspace";
import { listMaterials, listSubjects, saveSubject } from "../services/library";
import type { LibraryPage, MaterialType, Subject } from "../types/library";
import "../styles/documents.css";

export function DocumentsPage() {
  const { refreshMaterials } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const choosingForQuiz = params.get("for") === "quiz";
  const requestedDocument = Number(params.get("document"));
  const selectedId = Number.isSafeInteger(requestedDocument) && requestedDocument > 0 ? requestedDocument : null;
  const [revision, setRevision] = useState(0);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [subjectError, setSubjectError] = useState("");
  const [status, setStatus] = useState("");
  const [adding, setAdding] = useState<MaterialType | null>(() => params.get("upload") === "1" ? "pdf" : null);
  const [managing, setManaging] = useState(false);
  const [openSubject, setOpenSubject] = useState<Subject | null>(null);

  useEffect(() => {
    let active = true;
    listSubjects().then(response => { if (active) { setSubjects(response.data); setSubjectError(""); } }).catch(err => { if (active) setSubjectError(err instanceof Error ? err.message : "Could not load subjects."); });
    return () => { active = false; };
  }, [revision]);
  const changed = (message: string) => { setStatus(message); setRevision(value => value + 1); void refreshMaterials(); };
  const closeUpload = () => { setAdding(null); setParams(current => { const next = new URLSearchParams(current); next.delete("upload"); return next; }, { replace: true }); };
  const openDocument = (id: number) => {
    if (choosingForQuiz) { navigate(`/quizzes?document=${id}`); return; }
    setParams(current => { const next = new URLSearchParams(current); next.set("document", String(id)); return next; });
  };
  const closeDocument = () => setParams(current => { const next = new URLSearchParams(current); next.delete("document"); return next; }, { replace: true });
  return <div className="page materials-page documents-page">
    <div className="page-heading"><div><h1>Documents</h1>{choosingForQuiz && <Link className="text-action" to="/quizzes">Back to quiz</Link>}</div><div className="library-actions"><button className="primary-button compact" onClick={() => setAdding("pdf")}><ActionIcon icon={Upload} label="Upload" /></button></div></div>
    {status && <p className="notice" role="status">{status}</p>}
    {subjectError && <p className="form-error" role="alert">{subjectError} <button className="text-action" onClick={() => setRevision(value => value + 1)}>Retry</button></p>}
    <div className="library-toolbar"><button className="secondary-button" onClick={() => setManaging(true)}>Create subject</button></div>
    {subjects.length > 0 && <section className="subject-browser" aria-labelledby="subject-browser-heading"><div className="subject-browser-heading"><div><h2 id="subject-browser-heading">Subjects</h2><p>Select a subject to view its files.</p></div></div><div className="subject-browser-grid">{subjects.map(item => <button className="subject-browser-card" key={item.id} onClick={() => setOpenSubject(item)} aria-haspopup="dialog"><span className="subject-browser-icon"><FolderOpen aria-hidden="true" /></span><span><strong>{item.name}</strong><small>View files</small></span><ArrowRight aria-hidden="true" /></button>)}</div></section>}
    {adding && <MaterialEditor initialType={adding} subjects={subjects} onClose={closeUpload} onSaved={material => { if (choosingForQuiz) { setAdding(null); void refreshMaterials(); navigate(`/quizzes?document=${material.id}`); } else { closeUpload(); changed("Document saved."); } }} />}
    {selectedId && <MaterialReader key={selectedId} id={selectedId} subjects={subjects} onClose={closeDocument} onChanged={changed} />}
    {openSubject && <SubjectFilesModal subject={openSubject} choosingForQuiz={choosingForQuiz} onClose={() => setOpenSubject(null)} onOpen={id => { setOpenSubject(null); openDocument(id); }} onSubjectSaved={updated => { setSubjects(current => current.map(item => item.id === updated.id ? updated : item)); setOpenSubject(updated); changed("Subject updated."); }} />}
    {managing && <SubjectManager onClose={() => setManaging(false)} onChanged={() => changed("Subjects updated. Your materials are preserved.")} />}
  </div>;
}

function SubjectFilesModal({ subject, choosingForQuiz, onClose, onOpen, onSubjectSaved }: { subject: Subject; choosingForQuiz: boolean; onClose: () => void; onOpen: (id: number) => void; onSubjectSaved: (subject: Subject) => void }) {
  const [result, setResult] = useState<LibraryPage | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(subject.name);
  const [saving, setSaving] = useState(false);
  const [subjectError, setSubjectError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError("");
    listMaterials({ subject_id: String(subject.id), sort: "newest", page }, controller.signal)
      .then(response => { if (!controller.signal.aborted) setResult(response); })
      .catch(err => { if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Could not load this subject's files."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [subject.id, page, retry]);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving || !name.trim()) { if (!name.trim()) setSubjectError("Enter a subject name."); return; }
    setSaving(true); setSubjectError("");
    try {
      const response = await saveSubject(name.trim(), subject.id);
      onSubjectSaved(response.data);
      setEditing(false);
    } catch (err) { setSubjectError(err instanceof Error ? err.message : "Could not update the subject."); }
    finally { setSaving(false); }
  };

  return <Modal title={subject.name} onClose={onClose} headerActions={!editing ? <button className="icon-button" aria-label={`Edit ${subject.name}`} onClick={() => setEditing(true)}><Pencil aria-hidden="true" /></button> : undefined}>
    {editing ? <form className="standard-form subject-rename-form" onSubmit={save}><label>Edit subject name<input required maxLength={100} value={name} disabled={saving} onChange={event => setName(event.target.value)} /></label>{subjectError && <p className="form-error" role="alert">{subjectError}</p>}<div className="dialog-actions"><button className="primary-button" disabled={saving}>{saving ? "Saving..." : "Save subject"}</button><button type="button" className="secondary-button" disabled={saving} onClick={() => { setName(subject.name); setSubjectError(""); setEditing(false); }}>Cancel</button></div></form> : <p className="storage-note">Files in this subject</p>}
    {loading && <p role="status">Loading files...</p>}
    {error && <p className="form-error" role="alert">{error} <button className="text-action" onClick={() => setRetry(value => value + 1)}>Retry</button></p>}
    {!loading && !error && <>{result?.data.length ? <section className="subject-file-list" aria-label={`${subject.name} files`}>{result.data.map(item => <button key={item.id} className="subject-file" onClick={() => onOpen(item.id)}><span className="folder-icon purple"><FileText aria-hidden="true" /></span><span><strong>{item.title}</strong><small>{item.type === "note" ? "Note" : item.type.toUpperCase()} · {new Date(item.created_at).toLocaleDateString()}</small></span>{choosingForQuiz ? <ArrowRight aria-hidden="true" /> : <BookOpen aria-hidden="true" />}</button>)}</section> : <p className="storage-note">No files have been added to this subject yet.</p>}
      {Boolean(result?.meta.total && result.meta.last_page > 1) && <nav className="library-pagination" aria-label={`${subject.name} file pages`}><button className="secondary-button" disabled={page <= 1} onClick={() => setPage(value => value - 1)}><ActionIcon icon={ChevronLeft} label="Previous page" /></button><span>Page {result.meta.current_page} of {result.meta.last_page}</span><button className="secondary-button" disabled={page >= result.meta.last_page} onClick={() => setPage(value => value + 1)}><ActionIcon icon={ChevronRight} label="Next page" /></button></nav>}</>}
  </Modal>;
}
