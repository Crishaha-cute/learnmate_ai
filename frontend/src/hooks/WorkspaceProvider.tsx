import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { WorkspaceContext } from "./WorkspaceContext";
import { emptyWorkspace, loadWorkspace, workspaceKey, localDateKey } from "../services/workspace";
import type { DailyTaskId, Workspace } from "../types/workspace";
import { claimTaskReward } from "../services/dailyTasks";
import { useLocalDay } from "./useLocalDay";
import { listMaterials, materialMetadata } from "../services/library";

export function WorkspaceProvider({ email, children }: { email: string; children: ReactNode }) {
  const day = useLocalDay();
  const [loaded] = useState(() => {
    try { return { workspace: loadWorkspace(email), error: "" }; }
    catch (error) { return { workspace: emptyWorkspace(), error: error instanceof Error ? error.message : "Could not load study data." }; }
  });
  const [workspace, setWorkspace] = useState(loaded.workspace);
  const [error, setError] = useState(loaded.error);
  const current = useRef(workspace);
  const [libraryLoading, setLibraryLoading] = useState(true);
  const [libraryError, setLibraryError] = useState("");
  const generation = useRef(0);
  const refreshMaterials = useCallback(async () => {
    const version = ++generation.current;
    setLibraryLoading(true);
    try {
      const first = await listMaterials({ per_page: 100 });
      const materials = [...first.data];
      // Metadata only. Document text is fetched on demand and never persisted in browser storage.
      for (let page = 2; page <= first.meta.last_page; page++) materials.push(...(await listMaterials({ per_page: 100, page })).data);
      if (version !== generation.current) return;
      current.current = { ...current.current, materials: materials.map(materialMetadata) };
      setWorkspace(current.current); setLibraryError("");
    } catch (err) {
      if (version === generation.current) setLibraryError(err instanceof Error ? err.message : "Could not load your library.");
    } finally { if (version === generation.current) setLibraryLoading(false); }
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => void refreshMaterials(), 0);
    const sequence = generation;
    const visible = () => { if (document.visibilityState === "visible") void refreshMaterials(); };
    document.addEventListener("visibilitychange", visible);
    return () => { window.clearTimeout(timer); sequence.current++; document.removeEventListener("visibilitychange", visible); };
  }, [refreshMaterials]);
  const update = (change: (value: Workspace) => Workspace): boolean => {
    if (loaded.error) return false;
    try {
      const next = change(current.current);
      localStorage.setItem(workspaceKey(email), JSON.stringify({ ...next, materials: [] }));
      current.current = { ...next, materials: current.current.materials };
      setWorkspace(current.current);
      setError("");
      return true;
    } catch { setError("Your changes could not be saved. Check available browser storage and try again."); return false; }
  };
  const completeStudy = (sourceId: string, title: string) => update(value => {
    if (value.sessions.some(session => session.sourceId === sourceId && localDateKey(new Date(session.completedAt)) === localDateKey())) return value;
    return { ...value, sessions: [{ id: crypto.randomUUID(), sourceId, title, completedAt: new Date().toISOString() }, ...value.sessions] };
  });
  const claimTask = (taskId: DailyTaskId) => {
    const next = claimTaskReward(current.current, taskId);
    if (next === current.current) return false;
    return update(() => next);
  };
  return <WorkspaceContext.Provider value={{ workspace, error, update, completeStudy, claimTask, day, libraryLoading, libraryError, refreshMaterials }}>{children}</WorkspaceContext.Provider>;
}
