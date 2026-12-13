import { useEffect, useRef, useState, type DragEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, Check, CheckCheck, ChevronLeft, FileText, FileUp, ListOrdered, Sparkles, Type, X } from "lucide-react";
import { Modal } from "../components/Modal";
import { useDemo } from "../hooks/useDemo";
import { useWorkspace } from "../hooks/useWorkspace";
import { ApiError } from "../services/api";
import { createMaterial, getMaterial } from "../services/library";
import { quizFormats, readQuizSetup, saveQuizSetup } from "../services/quizSetup";
import type { StudyMaterial } from "../types/library";
import type { QuizDifficulty, QuizFormat } from "../types/quizSetup";
import "../styles/quizzes.css";
import { generateQuiz, aiError } from "../services/ai";
import { QuizHistory } from "../components/QuizHistory";
import { AssignedQuizzesSection } from "../components/AssignedQuizzesSection";
import { Toast } from "../components/Toast";

const formatIcons = { enumeration: ListOrdered, true_false: CheckCheck, identification: Type, multiple_choice: CheckCheck };
const errorMessage = (error: unknown) => error instanceof ApiError && Object.keys(error.errors).length ? Object.values(error.errors).flat().join(" ") : error instanceof Error ? error.message : "Something went wrong. Please try again.";

export function QuizzesPage() {
  const { profile } = useDemo();
  const navigate = useNavigate();
  const { refreshMaterials } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const [initial] = useState(() => {
    const saved = readQuizSetup(profile.email);
    const requested = Number(params.get("document"));
    const fromDocuments = Number.isSafeInteger(requested) && requested > 0;
    return { ...saved, materialId: fromDocuments ? requested : saved.materialId, fromDocuments };
  });
  const [source, setSource] = useState<StudyMaterial | null>(null);
  const [formats, setFormats] = useState<QuizFormat[]>(initial.formats ?? (initial.format ? [initial.format] : []));
  const format = formats[0] ?? null;
  const [generating, setGenerating] = useState(false);
  const [difficulty, setDifficulty] = useState<QuizDifficulty>(initial.difficulty);
  const [itemCount, setItemCount] = useState(String(initial.itemCount));
  const [setupStep, setSetupStep] = useState<"type" | "settings" | null>(null);
  const [restoring, setRestoring] = useState(Boolean(initial.materialId));
  const [uploading, setUploading] = useState(false);
  const uploadLock = useRef(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [generationToast, setGenerationToast] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    if (initial.materialId) getMaterial(initial.materialId)
      .then(response => { if (active) { setSource(response.data); if (initial.fromDocuments) setSetupStep("type"); } })
      .catch(err => { if (active) setError(err instanceof ApiError && err.status === 404 ? "Your previous document is no longer available. Upload or choose another one." : errorMessage(err)); })
      .finally(() => { if (active) setRestoring(false); });
    return () => { active = false; };
  }, [initial.materialId, initial.fromDocuments]);
  const remember = (materialId: number | null, nextFormat: QuizFormat | null) => {
    const count = Number(itemCount);
    try { saveQuizSetup(profile.email, { materialId, format: nextFormat, formats, difficulty, itemCount: Number.isInteger(count) && count >= 1 && count <= 30 ? count : initial.itemCount }); return true; }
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
    if ((type !== "pdf" && type !== "txt" && type !== "pptx" && type !== "docx") || !file.size || file.size > 10 * 1024 * 1024) { setError("Choose a non-empty PDF, TXT, PPTX, or DOCX document up to 10 MB."); return; }
    uploadLock.current = true; setUploading(true);
    try {
      const body = new FormData(); body.set("title", file.name.replace(/\.[^.]+$/, "").trim().slice(0, 200) || "Untitled document"); body.set("type", type); body.set("file", file);
      const response = await createMaterial(body);
      chooseSource(response.data); void refreshMaterials();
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
  const selectedFormat = formats.length ? { title: quizFormats.filter(item => formats.includes(item.id)).map(item => item.title).join(", ") } : null;
  const generate = async (overrideCount?: number) => {
    const count = overrideCount ?? Number(itemCount);
    if (!source || generating || !formats.length || !Number.isInteger(count) || count < formats.length || count > 30) return;
    setGenerating(true); setError("");
    try { const response = await generateQuiz(source.id, formats, difficulty, count); navigate(`/quiz/${response.data.session_id}`); }
    catch (err) { const message = aiError(err); setError(message); setGenerationToast(message); } finally { setGenerating(false); }
  };
  return <div className="page quiz-page">{generationToast && <Toast message={generationToast} onClose={() => setGenerationToast("")} />}
    <header className="quiz-page-header"><div><h1>Create a quiz</h1></div><Link className="text-action" to="/learning">Saved sessions</Link></header>
    <div className="quiz-workspace">
      <div className="quiz-main">
        <section className="quiz-panel" id="upload" aria-labelledby="quiz-source-heading">
          <div className="quiz-step-heading"><span aria-hidden="true">01</span><div><h2 id="quiz-source-heading">Document</h2></div></div>
          <div className={`quiz-dropzone${dragging ? " is-dragging" : ""}${uploading ? " is-uploading" : ""}`} onDragOver={event => { event.preventDefault(); if (!uploading && !restoring) setDragging(true); }} onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false); }} onDrop={drop} aria-busy={uploading}>
            <span className="quiz-upload-icon"><FileUp aria-hidden="true" /></span>
            <h3>{uploading ? "Uploading…" : "Drop a file"}</h3>
            <input ref={inputRef} id="quiz-document-upload" className="sr-only" tabIndex={-1} aria-label="Upload a quiz document" type="file" accept=".pdf,.txt,.pptx,.docx,application/pdf,text/plain,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.openxmlformats-officedocument.wordprocessingml.document" disabled={uploading || restoring} onChange={event => { const file = event.target.files?.[0]; if (file) void upload(file); }} />
            <button className="quiz-upload-button" disabled={uploading || restoring} onClick={() => inputRef.current?.click()}><FileUp aria-hidden="true" />{uploading ? "Uploading…" : "Upload"}</button>
          </div>
          <Link className="quiz-saved-source" to="/documents?for=quiz">{source ? "Change document" : "Choose document"}</Link>
          {restoring && <p className="quiz-inline-status" role="status">Restoring...</p>}
          {source && <div className="quiz-selected-source"><span className="quiz-document-icon"><FileText aria-hidden="true" /></span><div><span>SELECTED</span><strong>{source.title}</strong><small>{source.type.toUpperCase()}{source.file_size ? ` · ${(source.file_size / 1024).toFixed(1)} KB` : ""}</small></div><button className="icon-button" disabled={uploading} aria-label="Clear document selection" onClick={clearSource}><X aria-hidden="true" /></button></div>}
          {error && <p className="form-error" role="alert">{error}</p>}
          {source?.extraction_error && <p className="quiz-source-warning" role="status">{source.extraction_error}</p>}
        </section>

      </div>
      <aside className="quiz-summary quiz-panel" aria-labelledby="quiz-summary-heading"><div className="quiz-summary-top"><span className="quiz-summary-icon"><Sparkles aria-hidden="true" /></span><span>SETUP</span></div><h2 id="quiz-summary-heading">Quiz setup</h2><dl><div><dt>Document</dt><dd>{source?.title ?? "Not selected"}</dd></div><div><dt>Quiz type</dt><dd>{selectedFormat?.title ?? "Not selected"}</dd></div><div><dt>Difficulty</dt><dd className="quiz-difficulty-value">{difficulty}</dd></div><div><dt>Questions</dt><dd>{itemCount || "Not selected"}</dd></div></dl><button className="secondary-button full-button quiz-setup-button" disabled={!source || uploading || restoring} onClick={() => setSetupStep("type")}>{selectedFormat ? "Edit setup" : "Set up"}<ArrowRight aria-hidden="true" /></button><button className="quiz-generate-button" disabled={!source || !formats.length || generating || uploading || restoring} onClick={() => void generate()}><Sparkles aria-hidden="true" />{generating ? "Generating…" : "Generate quiz"}<ArrowRight aria-hidden="true" /></button></aside>
    </div>
    <p className="sr-only" role="status" aria-live="polite">{status}</p>
    <QuizHistory />
    {setupStep && source && <Modal key={setupStep} title={setupStep === "type" ? "Quiz type" : "Generate quiz"} onClose={() => { if (!generating) setSetupStep(null); }}>
      <div className="quiz-setup-dialog">
        <p className="quiz-setup-step">STEP {setupStep === "type" ? "1" : "2"} OF 2</p>
        <p className="quiz-setup-source">{source.title}</p>
        {setupStep === "type" ? <>

          <div className="quiz-formats quiz-modal-formats">{quizFormats.map(item => {
            const Icon = formatIcons[item.id];
            return <button type="button" key={item.id} className={`quiz-format-card${formats.includes(item.id) ? " is-selected" : ""}`} aria-pressed={formats.includes(item.id)} onClick={() => setFormats(current => current.includes(item.id) ? current.filter(value => value !== item.id) : [...current, item.id])}>
              <span className="quiz-format-top"><span className="quiz-format-icon"><Icon aria-hidden="true" /></span><span className="quiz-format-check" aria-hidden="true">{formats.includes(item.id) && <Check />}</span></span>
              <strong>{item.title}</strong><span className="quiz-format-description">{item.description}</span>
            </button>;
          })}</div>
          <div className="dialog-actions"><button className="primary-button" disabled={!formats.length} onClick={() => setSetupStep("settings")}>Continue<ArrowRight aria-hidden="true" /></button></div>
        </> : <form className="standard-form" onSubmit={event => {
          event.preventDefault();
          const count = Number(itemCount);
          if (!format || !Number.isInteger(count) || count < formats.length || count > 30) return;
          remember(source.id, format); setItemCount(String(count));
          void generate(count);
        }}>
          <p>{selectedFormat?.title}</p>
          <fieldset className="quiz-difficulty-options"><legend>Difficulty</legend>{(["easy", "medium", "hard"] as const).map(level => <label key={level} className={difficulty === level ? "is-selected" : ""}><input type="radio" name="quiz-difficulty" value={level} checked={difficulty === level} disabled={generating} onChange={() => setDifficulty(level)} /><span>{level}</span></label>)}</fieldset>
          <label>Questions<input type="number" required min={Math.max(1, formats.length)} max={30} step={1} value={itemCount} disabled={generating} onChange={event => setItemCount(event.target.value)} aria-describedby="quiz-item-count-hint" /><small id="quiz-item-count-hint">Up to 30; at least one per type.</small></label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="dialog-actions"><button type="button" className="secondary-button" disabled={generating} onClick={() => setSetupStep("type")}><ChevronLeft aria-hidden="true" />Back</button><button className="primary-button" type="submit" disabled={generating}><Sparkles aria-hidden="true" />{generating ? "Generating…" : "Generate quiz"}</button></div>
        </form>}
      </div>
    </Modal>}
    <AssignedQuizzesSection />
  </div>;
}
