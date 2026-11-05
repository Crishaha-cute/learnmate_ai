import { useEffect, useState, type FormEvent } from "react";
import { Download, Pencil, Trash2 } from "lucide-react";
import { Modal } from "./Modal";
import { AnimatedPet } from "./AnimatedPet";
import { useDemo } from "../hooks/useDemo";
import { useWorkspace } from "../hooks/useWorkspace";
import { ApiError } from "../services/api";
import { createMaterial, deleteMaterial, deleteSubject, getMaterial, materialFile, saveSubject, updateMaterial } from "../services/library";
import { todaySessions } from "../services/workspace";
import type { MaterialType, StudyMaterial, Subject } from "../types/library";

function errorText(error: unknown): string {
  if (error instanceof ApiError && Object.keys(error.errors).length) return Object.values(error.errors).flat().join(" ");
  return error instanceof Error ? error.message : "The request could not be completed. Please retry.";
}

export function MaterialEditor({ initialType = "note", material, subjects, onClose, onSaved }: { initialType?: MaterialType; material?: StudyMaterial; subjects: Subject[]; onClose: () => void; onSaved: (material: StudyMaterial) => void }) {
  const [type, setType] = useState<MaterialType>(material?.type ?? initialType);
  const [title, setTitle] = useState(material?.title ?? "");
  const [content, setContent] = useState(material?.content ?? "");
  const [subject, setSubject] = useState(material?.subject_id ? String(material.subject_id) : "");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async (event: FormEvent) => {
    event.preventDefault(); if (busy) return;
    setError("");
    if (!title.trim()) { setError("Enter a title."); return; }
    if (type === "note" && !content.trim()) { setError("Write some notes first."); return; }
    if (!material && type !== "note" && (!file || !file.size || file.size > 10 * 1024 * 1024)) { setError("Choose a non-empty PDF or TXT file up to 10 MB."); return; }
    setBusy(true);
    try {
      const subjectId = subject ? Number(subject) : null;
      let response: { data: StudyMaterial };
      if (material) response = await updateMaterial(material.id, { title: title.trim(), subject_id: subjectId, ...(type === "note" ? { content } : {}) });
      else if (type === "note") response = await createMaterial({ title: title.trim(), type, content, subject_id: subjectId });
      else {
        const form = new FormData(); form.set("title", title.trim()); form.set("type", type); if (subject) form.set("subject_id", subject); form.set("file", file!);
        response = await createMaterial(form);
      }
      onSaved(response.data);
    } catch (err) { setError(errorText(err)); }
    finally { setBusy(false); }
  };
  const form = <form className="standard-form" onSubmit={save} aria-busy={busy}>
    <fieldset className="library-fields" disabled={busy}>
      {!material && <label>Material type<select value={type} onChange={event => { setType(event.target.value as MaterialType); setFile(null); setError(""); }}><option value="note">Manual note</option><option value="pdf">PDF document</option><option value="txt">TXT document</option></select></label>}
      <label>Title<input required maxLength={200} value={title} onChange={event => setTitle(event.target.value)} /></label>
      <label>Subject<select value={subject} onChange={event => setSubject(event.target.value)}><option value="">No subject</option>{subjects.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      {type === "note" ? <label>Notes<textarea required maxLength={100000} rows={7} value={content} onChange={event => setContent(event.target.value)} /></label> : !material && <label>Document (maximum 10 MB)<input key={type} required type="file" accept={type === "pdf" ? ".pdf,application/pdf" : ".txt,text/plain"} onChange={event => setFile(event.target.files?.[0] ?? null)} /><small>{type === "txt" ? "Non-empty UTF-8 plain text, up to 1 MB of text." : "Text PDFs are extracted. Scanned pages need OCR, which is not available yet."}</small></label>}
    </fieldset>
    {error && <p className="form-error" role="alert">{error}</p>}
    {busy && <p role="status">{file ? "Uploading and reading your document…" : "Saving…"}</p>}
    <div className="dialog-actions"><button className="primary-button" disabled={busy}>{busy ? "Saving…" : "Save material"}</button><button type="button" className="secondary-button" disabled={busy} onClick={onClose}>Cancel</button></div>
  </form>;
  return <Modal title={material ? "Edit material" : "Add study material"} onClose={() => { if (!busy) onClose(); }}>{form}</Modal>;
}

export function MaterialReader({ id, subjects, onClose, onChanged, onUseForQuiz }: { id: number; subjects: Subject[]; onClose: () => void; onChanged: (message: string) => void; onUseForQuiz?: (material: StudyMaterial) => void }) {
  const { profile } = useDemo();
  const { workspace, completeStudy } = useWorkspace();
  const [material, setMaterial] = useState<StudyMaterial | null>(null);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    getMaterial(id).then(response => { if (active) { setMaterial(response.data); setError(""); } }).catch(err => { if (active) setError(errorText(err)); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id, retry]);
  const download = async () => {
    if (!material || busy) return;
    setBusy(true); setError("");
    try {
      const blob = await materialFile(id); const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a"); anchor.href = url; anchor.download = material.original_filename ?? material.title; anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!material || busy || !window.confirm(`Delete "${material.title}" and its private file? This cannot be undone.`)) return;
    setBusy(true); setError("");
    try { await deleteMaterial(id); onChanged("Material deleted."); onClose(); }
    catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  };
  const reviewed = todaySessions(workspace).some(session => session.sourceId === `material:${id}`);
  if (editing && material) return <MaterialEditor material={material} subjects={subjects} onClose={() => setEditing(false)} onSaved={updated => { setMaterial(updated); setEditing(false); setStatus("Material updated."); onChanged("Material updated."); }} />;
  return <Modal title={material?.title ?? (onUseForQuiz ? "Document details" : "Study material")} onClose={() => { if (!busy) onClose(); }}>
    {loading && <p role="status">Loading material…</p>}
    {error && <p className="form-error" role="alert">{error} {!material && <button className="text-action" onClick={() => { setLoading(true); setRetry(value => value + 1); }}>Retry</button>}</p>}
    {material && <>
      <AnimatedPet species={profile.petSpecies ?? "dragon"} animation="studying" size={100} />
      <p className="storage-note">{material.type.toUpperCase()} · {material.subject?.name ?? "No subject"}{material.file_size ? ` · ${(material.file_size / 1024).toFixed(1)} KB` : ""}</p>
      {material.extraction_error && <p className="notice">{material.extraction_error}</p>}
      {material.content ? <div className="note-content">{material.content}</div> : <p>Download this document to read it in your preferred viewer.</p>}
      {status && <p role="status">{status}</p>}
      <div className="dialog-actions">{material.original_filename && <button className="secondary-button" disabled={busy} onClick={download}><Download />Download</button>}<button className="secondary-button" disabled={busy} onClick={() => setEditing(true)}><Pencil />Edit</button>{onUseForQuiz ? <button className="primary-button" disabled={busy} onClick={() => onUseForQuiz(material)}>Use for quiz</button> : <button className="primary-button" disabled={reviewed || busy} onClick={() => { if (completeStudy(`material:${id}`, material.title)) setStatus("Study session recorded on this device."); else setError("Could not record your review on this device."); }}>{reviewed ? "Reviewed today" : "Mark as reviewed"}</button>}<button className="secondary-button danger-text" disabled={busy} onClick={remove}><Trash2 />Delete</button></div>
    </>}
  </Modal>;
}

export function SubjectManager({ subjects, onClose, onChanged }: { subjects: Subject[]; onClose: () => void; onChanged: () => void }) {
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<number | undefined>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (event: FormEvent) => {
    event.preventDefault(); if (busy) return; setBusy(true); setError("");
    try { await saveSubject(name.trim(), editing); setName(""); setEditing(undefined); onChanged(); }
    catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  };
  const remove = async (subject: Subject) => {
    if (busy || !window.confirm(`Delete subject "${subject.name}"? Its materials will be kept without a subject.`)) return;
    setBusy(true); setError("");
    try { await deleteSubject(subject.id); if (editing === subject.id) { setEditing(undefined); setName(""); } onChanged(); }
    catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  };
  return <Modal title="Manage subjects" onClose={() => { if (!busy) onClose(); }}><form className="standard-form" onSubmit={submit}><label>{editing ? "Rename subject" : "New subject"}<input required maxLength={100} value={name} disabled={busy} onChange={event => setName(event.target.value)} /></label><div className="dialog-actions"><button className="primary-button" disabled={busy}>{busy ? "Saving…" : editing ? "Save subject" : "Add subject"}</button>{editing && <button type="button" className="secondary-button" disabled={busy} onClick={() => { setEditing(undefined); setName(""); }}>Cancel rename</button>}</div></form>{error && <p className="form-error" role="alert">{error}</p>}<ul className="subject-list">{subjects.map(subject => <li key={subject.id}><span>{subject.name}</span><button className="icon-button" disabled={busy} aria-label={`Rename ${subject.name}`} onClick={() => { setEditing(subject.id); setName(subject.name); }}><Pencil /></button><button className="icon-button danger-text" disabled={busy} aria-label={`Delete ${subject.name}`} onClick={() => remove(subject)}><Trash2 /></button></li>)}</ul>{!subjects.length && <p className="storage-note">No subjects yet. Materials can also be saved without one.</p>}</Modal>;
}
