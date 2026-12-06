import { useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from "react";
import { FileText, FileUp, Sparkles, X } from "lucide-react";
import { Modal } from "./Modal";
import { MaterialSelect } from "./MaterialSelect";
import { aiError, generateFlashcards } from "../services/ai";
import { createMaterial } from "../services/library";
import { toast } from "../services/toast";
import { useWorkspace } from "../hooks/useWorkspace";

const ALLOWED_TYPES = new Set(["pdf", "txt", "pptx", "docx"]);
const MAX_FILE_BYTES = 10 * 1024 * 1024;

interface AiFlashcardsProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideTrigger?: boolean;
  onGenerated?: (deckId?: string) => void;
}

export function AiFlashcards({ open: controlledOpen, onOpenChange, hideTrigger = false, onGenerated }: AiFlashcardsProps) {
  const { refreshStudyData, refreshMaterials } = useWorkspace();
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = (next: boolean) => {
    if (onOpenChange) onOpenChange(next);
    else setInternalOpen(next);
  };

  const [mode, setMode] = useState<"existing" | "upload">("existing");
  const [source, setSource] = useState<number>();
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [count, setCount] = useState(10);
  const [busy, setBusy] = useState(false);
  const [stepLabel, setStepLabel] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const validateAndSetFile = (selected: File | null) => {
    setError("");
    if (!selected) {
      setFile(null);
      return;
    }
    const ext = selected.name.split(".").pop()?.toLowerCase() ?? "";
    if (!ALLOWED_TYPES.has(ext) || !selected.size || selected.size > MAX_FILE_BYTES) {
      setFile(null);
      setError("Choose a non-empty PDF, TXT, PPTX, or DOCX file up to 10 MB.");
      return;
    }
    setFile(selected);
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    validateAndSetFile(event.target.files?.[0] ?? null);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    if (busy) return;
    if (event.dataTransfer.files.length !== 1) {
      setError("Upload one document at a time.");
      return;
    }
    validateAndSetFile(event.dataTransfer.files[0]);
  };

  const handleClose = () => {
    if (busy) return;
    setError("");
    setOpen(false);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;

    let materialId = source;
    if (mode === "existing") {
      if (!materialId) {
        setError("Choose a document.");
        return;
      }
    } else {
      if (!file) {
        setError("Choose a PDF, TXT, PPTX, or DOCX file to upload.");
        return;
      }
    }

    setBusy(true);
    setError("");

    try {
      if (mode === "upload" && file) {
        const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
        if (!ALLOWED_TYPES.has(ext) || !file.size || file.size > MAX_FILE_BYTES) {
          throw new Error("Choose a non-empty PDF, TXT, PPTX, or DOCX file up to 10 MB.");
        }
        setStepLabel("Uploading document…");
        const body = new FormData();
        body.set("title", file.name.replace(/\.[^.]+$/, "").trim().slice(0, 200) || "Untitled document");
        body.set("type", ext);
        body.set("file", file);
        const uploaded = await createMaterial(body);
        materialId = uploaded.data.id;
        setSource(materialId);
        void refreshMaterials();
      }

      if (!materialId) {
        throw new Error("Could not determine source document.");
      }

      setStepLabel("Generating flashcards…");
      const generated = await generateFlashcards(materialId, count);
      await refreshStudyData();

      const msg = `${count} flashcards saved.`;
      setStatus(msg);
      toast.success(msg);
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setOpen(false);
      onGenerated?.(generated.deck_id);
    } catch (err) {
      const msg = aiError(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
      setStepLabel("");
    }
  };

  return (
    <>
      {!hideTrigger && (
        <button
          type="button"
          className="secondary-button compact"
          onClick={() => {
            setError("");
            setOpen(true);
          }}
        >
          Generate with AI
        </button>
      )}
      {status && <p className="notice" role="status">{status}</p>}
      {open && (
        <Modal title="Generate flashcards with AI" onClose={handleClose}>
          <form className="standard-form" onSubmit={handleSubmit}>
            <div
              className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-violet-50 border border-violet-100"
              role="tablist"
              aria-label="Document source"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === "existing"}
                disabled={busy}
                onClick={() => {
                  setMode("existing");
                  setError("");
                }}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold border-0 cursor-pointer transition ${
                  mode === "existing"
                    ? "bg-violet-600 text-white shadow-sm"
                    : "bg-transparent text-slate-600 hover:text-violet-700"
                }`}
              >
                Existing document
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "upload"}
                disabled={busy}
                onClick={() => {
                  setMode("upload");
                  setError("");
                }}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold border-0 cursor-pointer transition ${
                  mode === "upload"
                    ? "bg-violet-600 text-white shadow-sm"
                    : "bg-transparent text-slate-600 hover:text-violet-700"
                }`}
              >
                Upload new file
              </button>
            </div>

            <fieldset disabled={busy} className="library-fields">
              {mode === "existing" ? (
                <MaterialSelect value={source} onChange={setSource} />
              ) : (
                <div className="space-y-2">
                  <span className="block text-sm font-medium text-slate-700">Upload document</span>
                  <div
                    className={`rounded-xl border-2 border-dashed p-4 text-center transition ${
                      dragging
                        ? "border-violet-500 bg-violet-50"
                        : "border-violet-200 bg-violet-50/40 hover:border-violet-300"
                    }`}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (!busy) setDragging(true);
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
                    }}
                    onDrop={handleDrop}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,.txt,.pptx,.docx"
                      className="sr-only"
                      id="ai-flashcards-file-input"
                      onChange={handleFileChange}
                    />
                    {file ? (
                      <div className="flex items-center justify-between gap-2 text-left bg-white rounded-lg px-3 py-2 border border-violet-200">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="w-4 h-4 text-violet-600 shrink-0" aria-hidden="true" />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 truncate m-0">{file.name}</p>
                            <p className="text-xs text-slate-500 m-0">{(file.size / 1024).toFixed(1)} KB</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          aria-label="Remove selected file"
                          onClick={() => {
                            setFile(null);
                            if (fileInputRef.current) fileInputRef.current.value = "";
                          }}
                          className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 bg-transparent border-0 cursor-pointer"
                        >
                          <X className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    ) : (
                      <label htmlFor="ai-flashcards-file-input" className="cursor-pointer block">
                        <FileUp className="w-6 h-6 text-violet-600 mx-auto mb-1.5" aria-hidden="true" />
                        <span className="block text-sm font-semibold text-violet-700">
                          Choose a file or drag &amp; drop
                        </span>
                        <span className="block text-xs text-slate-500 mt-0.5">
                          PDF, TXT, PPTX, or DOCX up to 10 MB
                        </span>
                      </label>
                    )}
                  </div>
                </div>
              )}

              <label>
                Cards
                <input
                  type="number"
                  min={1}
                  max={30}
                  required
                  value={count}
                  onChange={(event) => setCount(Number(event.target.value))}
                />
              </label>

              <p className="storage-note">
                {mode === "upload"
                  ? "Saves the uploaded document to your library and generates flashcards with Gemini."
                  : "Uses the selected document with Gemini."}
              </p>

              {error && (
                <p className="form-error" role="alert">
                  {error}
                </p>
              )}

              <button
                className="primary-button inline-flex items-center justify-center gap-2"
                disabled={busy || (mode === "existing" ? !source : !file)}
              >
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                <span>{busy ? stepLabel || "Generating…" : "Generate flashcards"}</span>
              </button>
            </fieldset>
          </form>
        </Modal>
      )}
    </>
  );
}
