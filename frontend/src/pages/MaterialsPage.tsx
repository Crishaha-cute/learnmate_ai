import { ActionIcon } from "../components/ActionIcon";
import { FileText, Plus, Search, BookOpen, Upload, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
import { AnimatedPet } from "../components/AnimatedPet";
import { LegacyLibrary } from "../components/LegacyLibrary";
import { MaterialEditor, MaterialReader, SubjectManager } from "../components/StudyLibrary";
import { useDemo } from "../hooks/useDemo";
import { useWorkspace } from "../hooks/useWorkspace";
import { listMaterials, listSubjects } from "../services/library";
import type { LibraryPage, MaterialType, StudyMaterial, Subject } from "../types/library";

export function MaterialsPage() {
  const { profile } = useDemo();
  const { refreshMaterials } = useWorkspace();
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
  const [adding, setAdding] = useState<MaterialType | null>(null);
  const [selected, setSelected] = useState<StudyMaterial | null>(null);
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
  const hasFilters = Boolean(query || type || subject);
  return <div className="page materials-page">
    <div className="page-heading"><div><h1>Materials</h1></div><div className="library-actions"><button className="secondary-button compact" onClick={() => setAdding("note")}><ActionIcon icon={Plus} label="New note" /></button><button className="primary-button compact" onClick={() => setAdding("pdf")}><ActionIcon icon={Upload} label="Upload" /></button></div></div>
    {status && <p className="notice" role="status">{status}</p>}
    {subjectError && <p className="form-error" role="alert">{subjectError} <button className="text-action" onClick={() => setRevision(value => value + 1)}>Retry</button></p>}
    <div className="search-wrap"><Search /><input aria-label="Search study materials" maxLength={200} value={query} onChange={event => { setQuery(event.target.value); setPage(1); }} placeholder="Search by title" /></div>
    <div className="filter-row">{[["", "All"], ["note", "Notes"], ["pdf", "PDF"], ["txt", "TXT"]].map(([value, label]) => <button key={value} aria-pressed={type === value} className={type === value ? "active" : ""} onClick={() => { setType(value); setPage(1); }}>{label}</button>)}</div>
    <div className="library-toolbar standard-form"><label>Subject<select value={subject} onChange={event => { setSubject(event.target.value); setPage(1); }}><option value="">All subjects</option>{subjects.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label><label>Sort by<select value={sort} onChange={event => { setSort(event.target.value); setPage(1); }}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="title">Title A–Z</option><option value="title_desc">Title Z–A</option></select></label><button className="secondary-button" onClick={() => setManaging(true)}>Subjects</button></div>
    {loading && <p role="status">Loading...</p>}
    {error && <p className="form-error" role="alert">{error} <button className="text-action" onClick={() => setRevision(value => value + 1)}>Retry</button></p>}
    {!loading && !error && <><section className="folder-grid" aria-label="Study materials">{result?.data.map(item => <button className="folder-card" key={item.id} onClick={() => setSelected(item)}><span className="folder-icon purple"><FileText /></span><div><strong>{item.title}</strong><small>{item.type === "note" ? "Note" : item.type.toUpperCase()} · {item.subject?.name ?? "No subject"} · {new Date(item.created_at).toLocaleDateString()}</small></div><BookOpen /></button>)}</section>
      {!result?.data.length && <div className="empty-state"><AnimatedPet species={profile.petSpecies ?? "dragon"} animation="studying" size={120} className="center-mascot" /><h2>{hasFilters ? "No matching materials" : "No materials yet"}</h2><p>{hasFilters ? "Try another title or filter." : "Add a note, PDF, or TXT."}</p></div>}
      {Boolean(result?.meta.total) && <nav className="library-pagination" aria-label="Library pages"><button className="secondary-button" disabled={loading || page <= 1} onClick={() => { setLoading(true); setPage(value => value - 1); }}><ActionIcon icon={ChevronLeft} label="Previous page" /></button><span aria-live="polite">Page {result?.meta.current_page} of {result?.meta.last_page} · {result?.meta.total} materials</span><button className="secondary-button" disabled={loading || page >= (result?.meta.last_page ?? 1)} onClick={() => { setLoading(true); setPage(value => value + 1); }}><ActionIcon icon={ChevronRight} label="Next page" /></button></nav>}</>}
    <p className="storage-note">Private library | PDF/TXT: max 10 MB | Text: max 1 MB. AI/OCR unavailable.</p>
    <LegacyLibrary />
    {adding && <MaterialEditor initialType={adding} subjects={subjects} onClose={() => setAdding(null)} onSaved={() => { setAdding(null); setPage(1); changed("Material saved."); }} />}
    {selected && <MaterialReader id={selected.id} subjects={subjects} onClose={() => setSelected(null)} onChanged={changed} />}
    {managing && <SubjectManager subjects={subjects} onClose={() => setManaging(false)} onChanged={() => { setSubject(""); setPage(1); changed("Subjects updated. Your materials are preserved."); }} />}
  </div>;
}
