import { useEffect, useRef, useState, type DragEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowRight, Check, CheckCheck, ChevronLeft, ChevronRight, CircleHelp, Ellipsis, FileText, FileUp, ListOrdered, Search, ShieldCheck, Sparkles, Type, X } from "lucide-react";
import { AnimatedPet } from "../components/AnimatedPet";
import { LegacyLibrary } from "../components/LegacyLibrary";
import { MaterialReader } from "../components/StudyLibrary";
import { Modal } from "../components/Modal";
import { PetPracticeQuiz } from "../components/PetPracticeQuiz";
import { useDemo } from "../hooks/useDemo";
import { useWorkspace } from "../hooks/useWorkspace";
import { ApiError } from "../services/api";
import { createMaterial, getMaterial, listMaterials, listSubjects } from "../services/library";
import { quizFormats, readQuizSetup, saveQuizSetup } from "../services/quizSetup";
import type { LibraryPage, StudyMaterial, Subject } from "../types/library";
import type { QuizDifficulty, QuizFormat } from "../types/quizSetup";
import "../styles/quizzes.css";

const formatIcons = { enumeration: ListOrdered, true_false: CheckCheck, identification: Type };
const errorMessage = (error: unknown) => error instanceof ApiError && Object.keys(error.errors).length ? Object.values(error.errors).flat().join(" ") : error instanceof Error ? error.message : "Something went wrong. Please try again.";

export function QuizzesPage() {
  const { profile } = useDemo();
  const { refreshMaterials } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const [initial] = useState(() => {
    const saved = readQuizSetup(profile.email);
    const requested = Number(params.get("document"));
    return { ...saved, materialId: Number.isSafeInteger(requested) && requested > 0 ? requested : saved.materialId };
  });
  const [source, setSource] = useState<StudyMaterial | null>(null);
  const [format, setFormat] = useState<QuizFormat | null>(initial.format);
  const [difficulty, setDifficulty] = useState<QuizDifficulty>(initial.difficulty);
  const [itemCount, setItemCount] = useState(String(initial.itemCount));
  const [setupStep, setSetupStep] = useState<"type" | "settings" | null>(null);
  const [restoring, setRestoring] = useState(Boolean(initial.materialId));
  const [uploading, setUploading] = useState(false);
  const uploadLock = useRef(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [documents, setDocuments] = useState<LibraryPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [details, setDetails] = useState<number | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [sampleOpen, setSampleOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    if (initial.materialId) getMaterial(initial.materialId)
      .then(response => { if (active) setSource(response.data); })
      .catch(err => { if (active) setError(err instanceof ApiError && err.status === 404 ? "Your previous document is no longer available. Upload or choose another one." : errorMessage(err)); })
      .finally(() => { if (active) setRestoring(false); });
    return () => { active = false; };
  }, [initial.materialId]);
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true); setListError("");
      listMaterials({ search: query, page, per_page: 6 }, controller.signal)
        .then(response => { if (!controller.signal.aborted) { if (page > response.meta.last_page) setPage(response.meta.last_page); else setDocuments(response); } })
        .catch(err => { if (!controller.signal.aborted) setListError(errorMessage(err)); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 200);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [query, page, revision]);
  useEffect(() => {
    if (!details) return;
    let active = true;
    listSubjects().then(response => { if (active) setSubjects(response.data); }).catch(err => { if (active) setError(errorMessage(err)); });
    return () => { active = false; };
  }, [details]);
  const remember = (materialId: number | null, nextFormat: QuizFormat | null) => {
    const count = Number(itemCount);
    try { saveQuizSetup(profile.email, { materialId, format: nextFormat, difficulty, itemCount: Number.isInteger(count) && count >= 1 && count <= 100 ? count : initial.itemCount }); return true; }
    catch { setError("Your choices could not be remembered. Keep this page open to continue."); return false; }
  };
  const chooseSource = (material: StudyMaterial) => {
    setSource(material); setError(""); setStatus(`“${material.title}” selected. Choose your quiz format.`);
    remember(material.id, format); setParams({ document: String(material.id) }, { replace: true });
    setSetupStep("type");
  };
  const upload = async (file: File) => {
    if (uploadLock.current || restoring) return;
    const type = file.name.split(".").pop()?.toLowerCase();
    setError(""); setStatus("");
    if ((type !== "pdf" && type !== "txt") || !file.size || file.size > 10 * 1024 * 1024) { setError("Choose a non-empty PDF or TXT document up to 10 MB."); return; }
    uploadLock.current = true; setUploading(true);
    try {
      const body = new FormData(); body.set("title", file.name.replace(/\.[^.]+$/, "").trim().slice(0, 200) || "Untitled document"); body.set("type", type); body.set("file", file);
      const response = await createMaterial(body);
      chooseSource(response.data); setPage(1); setRevision(value => value + 1); void refreshMaterials();
    } catch (err) { setError(errorMessage(err)); }
    finally { uploadLock.current = false; setUploading(false); if (inputRef.current) inputRef.current.value = ""; }
  };
  const drop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault(); setDragging(false);
    if (uploadLock.current || restoring) return;
    if (event.dataTransfer.files.length !== 1) { setError("Upload one document at a time."); return; }
    void upload(event.dataTransfer.files[0]);
  };
  const clearSource = () => { setSource(null); setError(""); setParams({}, { replace: true }); remember(null, format); setStatus("Document selection cleared. Your uploaded file is still saved."); };
  const changed = (message: string) => {
    setStatus(message); setRevision(value => value + 1); void refreshMaterials();
    if (source?.id === details) {
      if (message === "Material deleted.") { clearSource(); setStatus("Document deleted. Choose another source for your quiz."); }
      else void getMaterial(source.id).then(response => setSource(response.data)).catch(err => setError(errorMessage(err)));
    }
  };
  const selectedFormat = quizFormats.find(item => item.id === format);
  return <div className="page quiz-page">
    <header className="quiz-page-header"><div><h1>Create a quiz</h1></div><button className="quiz-help-button" onClick={() => setSampleOpen(true)}><CircleHelp aria-hidden="true" /><span>Sample</span></button></header>
    <div className="quiz-workspace">
      <div className="quiz-main">
        <section className="quiz-panel" id="upload" aria-labelledby="quiz-source-heading">
          <div className="quiz-step-heading"><span aria-hidden="true">01</span><div><h2 id="quiz-source-heading">Document</h2><p>Upload or select a saved file.</p></div></div>
          <div className={`quiz-dropzone${dragging ? " is-dragging" : ""}${uploading ? " is-uploading" : ""}`} onDragOver={event => { event.preventDefault(); if (!uploading && !restoring) setDragging(true); }} onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false); }} onDrop={drop} aria-busy={uploading}>
            <span className="quiz-upload-icon"><FileUp aria-hidden="true" /></span>
            <h3>{uploading ? "Uploading your document…" : "Drop a file"}</h3><p>{uploading ? "Reading file..." : "PDF or TXT, up to 10 MB"}</p>
            <input ref={inputRef} id="quiz-document-upload" className="sr-only" tabIndex={-1} aria-label="Upload a quiz document" type="file" accept=".pdf,.txt,application/pdf,text/plain" disabled={uploading || restoring} onChange={event => { const file = event.target.files?.[0]; if (file) void upload(file); }} />
            <button className="quiz-upload-button" disabled={uploading || restoring} onClick={() => inputRef.current?.click()}><FileUp aria-hidden="true" />{uploading ? "Uploading…" : "Upload"}</button>
            <span className="quiz-file-hint">TXT: UTF-8, max 1 MB text.</span>
          </div>
          {restoring && <p className="quiz-inline-status" role="status">Restoring...</p>}
          {source && <div className="quiz-selected-source"><span className="quiz-document-icon"><FileText aria-hidden="true" /></span><div><span>SELECTED</span><strong>{source.title}</strong><small>{source.type.toUpperCase()}{source.file_size ? ` · ${(source.file_size / 1024).toFixed(1)} KB` : ""}</small></div><button className="icon-button" disabled={uploading} aria-label="Clear document selection" onClick={clearSource}><X aria-hidden="true" /></button></div>}
          {error && <p className="form-error" role="alert">{error}</p>}
          {source?.extraction_error && <p className="quiz-source-warning" role="status">{source.extraction_error}</p>}
          <p className="quiz-privacy"><ShieldCheck aria-hidden="true" />Private to you</p>
        </section>

      </div>
      <aside className="quiz-summary quiz-panel" aria-labelledby="quiz-summary-heading"><div className="quiz-summary-top"><span className="quiz-summary-icon"><Sparkles aria-hidden="true" /></span><span>SETUP</span></div><h2 id="quiz-summary-heading">Quiz setup</h2><dl><div><dt>Document</dt><dd>{source?.title ?? "Not selected"}</dd></div><div><dt>Quiz type</dt><dd>{selectedFormat?.title ?? "Not selected"}</dd></div><div><dt>Difficulty</dt><dd className="quiz-difficulty-value">{difficulty}</dd></div><div><dt>Questions</dt><dd>{itemCount || "Not selected"}</dd></div></dl><button className="secondary-button full-button quiz-setup-button" disabled={!source || uploading || restoring} onClick={() => setSetupStep("type")}>{selectedFormat ? "Edit setup" : "Set up"}<ArrowRight aria-hidden="true" /></button><button className="quiz-generate-button" disabled aria-describedby="quiz-availability"><Sparkles aria-hidden="true" />Generate quiz<ArrowRight aria-hidden="true" /></button><p id="quiz-availability" className="quiz-availability">Generation unavailable. Setup only.</p><div className="quiz-companion"><AnimatedPet species={profile.petSpecies ?? "dragon"} animation={format && source ? "happy" : "studying"} size={76} /><div><strong>{profile.petName}</strong><span>Study buddy</span></div></div></aside>
    </div>
    <section className="quiz-documents quiz-panel" id="documents" aria-labelledby="quiz-documents-heading"><div className="quiz-documents-heading"><div><h2 id="quiz-documents-heading">Documents</h2></div><span className="quiz-document-count">{documents?.meta.total ?? 0} saved</span></div><div className="quiz-document-search"><Search aria-hidden="true" /><input aria-label="Search saved documents" placeholder="Search documents by title" maxLength={200} value={query} onChange={event => { setQuery(event.target.value); setPage(1); }} /></div>
      {loading && <p className="quiz-inline-status" role="status">Loading...</p>}{listError && <p className="form-error" role="alert">{listError} <button className="text-action" onClick={() => setRevision(value => value + 1)}>Retry</button></p>}
      {!loading && !listError && <>{documents?.data.length ? <ul className="quiz-document-list">{documents.data.map(item => <li key={item.id} className={source?.id === item.id ? "is-selected" : ""}><button className="quiz-document-select" disabled={uploading || restoring} onClick={() => chooseSource(item)} aria-label={`Use ${item.title} for a quiz`} aria-pressed={source?.id === item.id}><span className="quiz-document-icon"><FileText aria-hidden="true" /></span><span><strong>{item.title}</strong><small>{item.type.toUpperCase()} · {new Date(item.created_at).toLocaleDateString()}</small></span>{source?.id === item.id ? <Check aria-hidden="true" /> : <ArrowRight aria-hidden="true" />}</button><button className="quiz-document-details icon-button" aria-label={`Details for ${item.title}`} onClick={() => setDetails(item.id)}><Ellipsis aria-hidden="true" /></button></li>)}</ul> : <div className="quiz-documents-empty"><FileText aria-hidden="true" /><h3>{query ? "No matching documents" : "No documents yet"}</h3><p>{query ? "Try a different title." : "Upload a PDF or TXT."}</p></div>}
      {Boolean(documents?.meta.total) && <nav className="quiz-pagination" aria-label="Document pages"><span>Page {documents?.meta.current_page} of {documents?.meta.last_page}</span><div><button className="icon-button" aria-label="Previous documents" disabled={page <= 1} onClick={() => { setLoading(true); setPage(value => value - 1); }}><ChevronLeft /></button><button className="icon-button" aria-label="Next documents" disabled={page >= (documents?.meta.last_page ?? 1)} onClick={() => { setLoading(true); setPage(value => value + 1); }}><ChevronRight /></button></div></nav>}</>}
      <LegacyLibrary />
    </section>
    <p className="sr-only" role="status" aria-live="polite">{status}</p>
    {details && <MaterialReader id={details} subjects={subjects} onClose={() => setDetails(null)} onChanged={changed} onUseForQuiz={material => { chooseSource(material); setDetails(null); }} />}
    {setupStep && source && <Modal key={setupStep} title={setupStep === "type" ? "Quiz type" : "Quiz settings"} onClose={() => setSetupStep(null)}>
      <div className="quiz-setup-dialog">
        <p className="quiz-setup-step">STEP {setupStep === "type" ? "1" : "2"} OF 2</p>
        <p className="quiz-setup-source">{source.title}</p>
        {setupStep === "type" ? <>

          <div className="quiz-formats quiz-modal-formats">{quizFormats.map(item => {
            const Icon = formatIcons[item.id];
            return <button type="button" key={item.id} className={`quiz-format-card${format === item.id ? " is-selected" : ""}`} aria-pressed={format === item.id} onClick={() => { setFormat(item.id); remember(source.id, item.id); setSetupStep("settings"); }}>
              <span className="quiz-format-top"><span className="quiz-format-icon"><Icon aria-hidden="true" /></span><span className="quiz-format-check" aria-hidden="true">{format === item.id && <Check />}</span></span>
              <strong>{item.title}</strong><span className="quiz-format-description">{item.description}</span>
            </button>;
          })}</div>
        </> : <form className="standard-form" onSubmit={event => {
          event.preventDefault();
          const count = Number(itemCount);
          if (!format || !Number.isInteger(count) || count < 1 || count > 100) return;
          const saved = remember(source.id, format); setItemCount(String(count)); setSetupStep(null); setStatus(saved ? "Quiz setup saved. Quiz generation is not connected yet." : "Quiz setup is ready for this visit, but could not be remembered.");
        }}>
          <p>{selectedFormat?.title}</p>
          <fieldset className="quiz-difficulty-options"><legend>Difficulty</legend>{(["easy", "medium", "hard"] as const).map(level => <label key={level} className={difficulty === level ? "is-selected" : ""}><input type="radio" name="quiz-difficulty" value={level} checked={difficulty === level} onChange={() => setDifficulty(level)} /><span>{level}</span></label>)}</fieldset>
          <label>Questions<input type="number" required min={1} max={100} step={1} value={itemCount} onChange={event => setItemCount(event.target.value)} aria-describedby="quiz-item-count-hint" /><small id="quiz-item-count-hint">1-100 questions.</small></label>
          <div className="dialog-actions"><button type="button" className="secondary-button" onClick={() => setSetupStep("type")}><ChevronLeft aria-hidden="true" />Back</button><button className="primary-button" type="submit">Save<Check aria-hidden="true" /></button></div>
          <p className="storage-note">Generation unavailable. Setup only.</p>
        </form>}
      </div>
    </Modal>}
    {sampleOpen && <Modal title="Sample" onClose={() => setSampleOpen(false)}><PetPracticeQuiz /></Modal>}
  </div>;
}
