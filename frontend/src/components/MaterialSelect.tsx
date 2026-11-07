import { useEffect, useState } from "react";
import { listMaterials } from "../services/library";
import type { StudyMaterial } from "../types/library";

export function MaterialSelect({ value, onChange, optional = false }: { value: number | undefined; onChange: (id: number | undefined) => void; optional?: boolean }) {
  const [materials, setMaterials] = useState<StudyMaterial[]>([]);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    void (async () => {
      const first = await listMaterials({ per_page: 100 }); const all = [...first.data];
      for (let page = 2; page <= first.meta.last_page; page++) all.push(...(await listMaterials({ page, per_page: 100 })).data);
      if (active) { setMaterials(all); setError(""); }
    })().catch(err => { if (active) setError(err instanceof Error ? err.message : "Could not load documents."); });
    return () => { active = false; };
  }, [revision]);
  return <><label>Document<select required={!optional} value={value ?? ""} onChange={event => onChange(event.target.value ? Number(event.target.value) : undefined)}><option value="">{optional ? "Find relevant documents" : "Choose a document"}</option>{materials.map(material => <option key={material.id} value={material.id}>{material.title}</option>)}</select></label>{error && <p className="form-error" role="alert">{error} <button className="text-action" type="button" onClick={() => setRevision(value => value + 1)}>Retry</button></p>}</>;
}
