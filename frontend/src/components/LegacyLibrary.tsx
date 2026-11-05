import { useState } from "react";
import { Modal } from "./Modal";
import { useDemo } from "../hooks/useDemo";
import { legacyMaterials, readFile } from "../services/workspace";

// Keep earlier local work readable without silently uploading private content.
export function LegacyLibrary() {
  const { profile } = useDemo();
  const [saved] = useState(() => {
    try { return { materials: legacyMaterials(profile.email), error: "" }; }
    catch { return { materials: [], error: "Earlier browser materials could not be read. Export your browser data before resetting storage." }; }
  });
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const download = async (id: string, name: string) => {
    if (busy) return; setBusy(true); setError("");
    try {
      const blob = await readFile(id); const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a"); anchor.href = url; anchor.download = name; anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) { setError(err instanceof Error ? err.message : "Could not download the earlier file."); }
    finally { setBusy(false); }
  };
  if (saved.error) return <p className="form-error" role="alert">{saved.error}</p>;
  if (!saved.materials.length) return null;
  return <><p className="storage-note">You have {saved.materials.length} earlier materials on this device. <button className="text-action" onClick={() => setOpen(true)}>View earlier browser library</button>. These have not been uploaded.</p>{open && <Modal title="Earlier browser library" onClose={() => { if (!busy) setOpen(false); }}><p className="storage-note">Read or download your previous materials here, then save them to your private library if you choose. Settings can export the earlier notes as JSON.</p>{error && <p role="alert" className="form-error">{error}</p>}{saved.materials.map(item => <details className="legacy-material" key={item.id}><summary>{item.title}</summary><p className="storage-note">{item.kind}</p>{item.kind === "Links" && /^https?:\/\//i.test(item.content) ? <a className="secondary-button" href={item.content} target="_blank" rel="noopener noreferrer">Open saved link</a> : <div className="note-content">{item.content}</div>}{item.fileName && <button className="secondary-button" disabled={busy} onClick={() => void download(item.id, item.fileName!)}>Download {item.fileName}</button>}</details>)}</Modal>}</>;
}
