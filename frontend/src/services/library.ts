import { request } from "./api";
import type { LibraryPage, LibraryQuery, StudyMaterial, Subject } from "../types/library";
import type { Material } from "../types/workspace";
import { activityUpdated } from "./progress";

export const listSubjects = () => request<{ data: Subject[] }>("/api/subjects");
export const saveSubject = (name: string, id?: number) => request<{ data: Subject }>(`/api/subjects${id ? `/${id}` : ""}`, { method: id ? "PATCH" : "POST", body: JSON.stringify({ name }) });
export const deleteSubject = (id: number) => request<void>(`/api/subjects/${id}`, { method: "DELETE" });
export function listMaterials(query: LibraryQuery = {}, signal?: AbortSignal) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value !== undefined && value !== "") params.set(key, String(value));
  return request<LibraryPage>(`/api/study-materials?${params}`, { signal });
}
export const getMaterial = (id: number) => request<{ data: StudyMaterial }>(`/api/study-materials/${id}`);
export async function createMaterial(body: FormData | { title: string; type: "note"; content: string; subject_id: number | null }) {
  const response = await request<{ data: StudyMaterial }>("/api/study-materials", { method: "POST", body: body instanceof FormData ? body : JSON.stringify(body) });
  if (response.data.type !== "note") activityUpdated();
  return response;
}
export const updateMaterial = (id: number, body: { title: string; subject_id: number | null; content?: string }) => request<{ data: StudyMaterial }>(`/api/study-materials/${id}`, { method: "PATCH", body: JSON.stringify(body) });
export const deleteMaterial = (id: number) => request<void>(`/api/study-materials/${id}`, { method: "DELETE" });
export const materialFile = (id: number) => request<Blob>(`/api/study-materials/${id}/file`, {}, true, "blob");
export function materialMetadata(item: StudyMaterial): Material {
  return { id: `material:${item.id}`, title: item.title, kind: item.type === "note" ? "Notes" : "Documents", content: "", createdAt: item.created_at };
}
