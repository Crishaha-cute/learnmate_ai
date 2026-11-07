import { ActionIcon } from "../components/ActionIcon";
import { FileText, Plus, Search, BookOpen, Upload, ChevronLeft, ChevronRight, ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AnimatedPet } from "../components/AnimatedPet";
import { LegacyLibrary } from "../components/LegacyLibrary";
import { MaterialEditor, MaterialReader, SubjectManager } from "../components/StudyLibrary";
import { useDemo } from "../hooks/useDemo";
import { useWorkspace } from "../hooks/useWorkspace";
import { listMaterials, listSubjects } from "../services/library";
import type { LibraryPage, MaterialType, Subject } from "../types/library";
import "../styles/documents.css";

export function DocumentsPage() {
  const { profile } = useDemo();
  const { refreshMaterials } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const choosingForQuiz = params.get("for") === "quiz";
  const requestedDocument = Number(params.get("document"));
  const selectedId = Number.isSafeInteger(requestedDocument) && requestedDocument > 0 ? requestedDocument : null;
  const [query, setQuery] = useState("");
  const [type, setType] = useState("");
  const [subject, setSubject] = useState("");
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<LibraryPage | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [subjectError, setSubjectError] = useState("");
  const [status, setStatus] = useState("");
  const [adding, setAdding] = useState<MaterialType | null>(() => params.get("upload") === "1" ? "pdf" : null);
  const [managing, setManaging] = useState(false);

  useEffect(() => {
    let active = true;
    listSubjects().then(response => { if (active) { setSubjects(response.data); setSubjectError(""); } }).catch(err => { if (active) setSubjectError(err instanceof Error ? err.message : "Could not load subjects."); });
    return () => { active = false; };
  }, [revision]);
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true); setError("");
      listMaterials({ search: query, type, subject_id: subject, sort, page }, controller.signal)
        .then(response => {
          if (controller.signal.aborted) return;
          if (page > response.meta.last_page) setPage(response.meta.last_page);
          else setResult(response);
        })
        .catch(err => { if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Could not load materials."); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 200);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [query, type, subject, sort, page, revision]);
  const changed = (message: string) => { setStatus(message); setRevision(value => value + 1); void refreshMaterials(); };
  const closeUpload = () => { setAdding(null); setParams(current => { const next = new URLSearchParams(current); next.delete("upload"); return next; }, { replace: true }); };
  const openDocument = (id: number) => {
    if (choosingForQuiz) { navigate(`/quizzes?document=${id}`); return; }
    setParams(current => { const next = new URLSearchParams(current); next.set("document", String(id)); return next; });
  };
  const closeDocument = () => setParams(current => { const next = new URLSearchParams(current); next.delete("document"); return next; }, { replace: true });
  const hasFilters = Boolean(query || type || subject);
  return <div className="page materials-page documents-page">
    <div className="page-heading"><div><h1>Documents</h1>{choosingForQuiz && <Link className="text-action" to="/quizzes">Back to quiz</Link>}</div><div className="library-actions"><button className="secondary-button compact" onClick={() => setAdding("note")}><ActionIcon icon={Plus} label="New note" /></button><button className="primary-button compact" onClick={() => setAdding("pdf")}><ActionIcon icon={Upload} label="Upload" /></button></div></div>
    {status && <p className="notice" role="status">{status}</p>}
    {subjectError && <p className="form-error" role="alert">{subjectError} <button className="text-action" onClick={() => setRevision(value => value + 1)}>Retry</button></p>}
    <div className="search-wrap"><Search aria-hidden="true" /><input aria-label="Search documents" maxLength={200} value={query} onChange={event => { setQuery(event.target.value); setPage(1); }} placeholder="Search by title" /></div>
    <div className="filter-row">{[["", "All"], ["note", "Notes"], ["pdf", "PDF"], ["txt", "TXT"]].map(([value, label]) => <button key={value} aria-pressed={type === value} className={type === value ? "active" : ""} onClick={() => { setType(value); setPage(1); }}>{label}</button>)}</div>
    <div className="library-toolbar standard-form"><label>Subject<select value={subject} onChange={event => { setSubject(event.target.value); setPage(1); }}><option value="">All subjects</option>{subjects.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label><label>Sort by<select value={sort} onChange={event => { setSort(event.target.value); setPage(1); }}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="title">Title A–Z</option><option value="title_desc">Title Z–A</option></select></label><button className="secondary-button" onClick={() => setManaging(true)}>Subjects</button></div>
    {loading && <p role="status">Loading...</p>}
    {error && <p className="form-error" role="alert">{error} <button className="text-action" onClick={() => setRevision(value => value + 1)}>Retry</button></p>}
    {!loading && !error && <><section className="folder-grid" aria-label="Saved documents">{result?.data.map(item => <article className="document-library-card" key={item.id}><button className="folder-card" onClick={() => openDocument(item.id)} aria-label={`${choosingForQuiz ? "Use for quiz" : "Open document"}: ${item.title}`}><span className="folder-icon purple"><FileText aria-hidden="true" /></span><div><strong>{item.title}</strong><small>{item.type === "note" ? "Note" : item.type.toUpperCase()} · {item.subject?.name ?? "No subject"} · {new Date(item.created_at).toLocaleDateString()}</small></div>{choosingForQuiz ? <ArrowRight aria-hidden="true" /> : <BookOpen aria-hidden="true" />}</button>{!choosingForQuiz && <Link className="document-quiz-link" to={`/quizzes?document=${item.id}`}>Use for quiz <ArrowRight aria-hidden="true" /></Link>}</article>)}</section>
      {!result?.data.length && <div className="empty-state"><AnimatedPet species={profile.petSpecies ?? "dragon"} animation="studying" size={120} className="center-mascot" /><h2>{hasFilters ? "No matching documents" : "No documents yet"}</h2><p>{hasFilters ? "Try another title or filter." : "Add a note, PDF, or TXT."}</p></div>}
      {Boolean(result?.meta.total) && <nav className="library-pagination" aria-label="Document pages"><button className="secondary-button" disabled={loading || page <= 1} onClick={() => { setLoading(true); setPage(value => value - 1); }}><ActionIcon icon={ChevronLeft} label="Previous page" /></button><span aria-live="polite">Page {result?.meta.current_page} of {result?.meta.last_page} · {result?.meta.total} documents</span><button className="secondary-button" disabled={loading || page >= (result?.meta.last_page ?? 1)} onClick={() => { setLoading(true); setPage(value => value + 1); }}><ActionIcon icon={ChevronRight} label="Next page" /></button></nav>}</>}
    <p className="storage-note">Private library | PDF/TXT: max 10 MB | Text: max 1 MB. Scanned PDFs can use Gemini extraction.</p>
    <LegacyLibrary />
    {adding && <MaterialEditor initialType={adding} subjects={subjects} onClose={closeUpload} onSaved={material => { if (choosingForQuiz) { setAdding(null); void refreshMaterials(); navigate(`/quizzes?document=${material.id}`); } else { closeUpload(); setPage(1); changed("Document saved."); } }} />}
    {selectedId && <MaterialReader key={selectedId} id={selectedId} subjects={subjects} onClose={closeDocument} onChanged={changed} />}
    {managing && <SubjectManager subjects={subjects} onClose={() => setManaging(false)} onChanged={() => { setSubject(""); setPage(1); changed("Subjects updated. Your materials are preserved."); }} />}
  </div>;
}
