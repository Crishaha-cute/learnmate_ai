import type { Workspace } from "../types/workspace";

export const emptyWorkspace = (): Workspace => ({
  materials: [], cards: [], sessions: [], dailyGoal: 3, reminders: false, taskClaims: [],
  petCare: { fedAt: null, playedAt: null, trainedAt: null, theme: "lavender" },
});
export const workspaceKey = (email: string) => `learnmate-workspace-v2:${email.trim().toLowerCase()}`;
// Previous browser-only libraries remain available for explicit export; never auto-upload them.
export function legacyMaterials(email: string): Workspace["materials"] {
  const raw = localStorage.getItem(`learnmate-workspace:${email.trim().toLowerCase()}`);
  if (!raw) return [];
  const saved = JSON.parse(raw) as Partial<Workspace>;
  return Array.isArray(saved.materials) ? saved.materials : [];
}
export function loadWorkspace(email: string): Workspace {
  const raw = localStorage.getItem(workspaceKey(email)) ?? localStorage.getItem(`learnmate-workspace:${email.trim().toLowerCase()}`);
  if (!raw) return emptyWorkspace();
  const saved = JSON.parse(raw) as Partial<Workspace>;
  if (!Array.isArray(saved.materials) || !Array.isArray(saved.cards) || !Array.isArray(saved.sessions)) {
    throw new Error("Saved study data could not be read. Export your browser data before resetting it.");
  }
  return { ...emptyWorkspace(), ...saved, materials: [], taskClaims: Array.isArray(saved.taskClaims) ? saved.taskClaims : [], petCare: { ...emptyWorkspace().petCare, ...saved.petCare } };
}
export function localDateKey(date = new Date()): string {
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}
export function todaySessions(workspace: Workspace) {
  return workspace.sessions.filter(session => localDateKey(new Date(session.completedAt)) === localDateKey());
}
export function studyStreak(workspace: Workspace): number {
  const days = new Set(workspace.sessions.map(session => localDateKey(new Date(session.completedAt))));
  const date = new Date();
  if (!days.has(localDateKey(date))) date.setDate(date.getDate() - 1);
  let streak = 0;
  while (days.has(localDateKey(date))) { streak++; date.setDate(date.getDate() - 1); }
  return streak;
}

// Documents stay in this browser. Do not send private files to unconfigured APIs.
function openFiles(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("learnmate-files", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("files");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error("Browser file storage is unavailable."));
  });
}
export async function saveFile(id: string, file: File): Promise<void> {
  const db = await openFiles();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction("files", "readwrite");
      transaction.objectStore("files").put(file, id);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(new Error("Could not save this file. Check browser storage space."));
      transaction.onabort = () => reject(new Error("File storage was interrupted."));
    });
  } finally { db.close(); }
}
export async function readFile(id: string): Promise<Blob> {
  const db = await openFiles();
  try {
    return await new Promise<Blob>((resolve, reject) => {
      const request = db.transaction("files").objectStore("files").get(id);
      request.onsuccess = () => request.result instanceof Blob ? resolve(request.result) : reject(new Error("This file is no longer in browser storage. Please add it again."));
      request.onerror = () => reject(new Error("Could not read the saved file."));
    });
  } finally { db.close(); }
}
export async function removeFile(id: string): Promise<void> {
  const db = await openFiles();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction("files", "readwrite");
      transaction.objectStore("files").delete(id);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(new Error("Could not remove the saved file."));
      transaction.onabort = () => reject(new Error("File deletion was interrupted."));
    });
  } finally { db.close(); }
}
