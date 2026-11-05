import { createContext } from "react";
import type { DailyTaskId, Workspace } from "../types/workspace";

export interface WorkspaceValue {
  workspace: Workspace;
  error: string;
  update: (change: (current: Workspace) => Workspace) => boolean;
  completeStudy: (sourceId: string, title: string) => boolean;
  claimTask: (taskId: DailyTaskId) => boolean;
  day: string;
  libraryLoading: boolean;
  libraryError: string;
  refreshMaterials: () => Promise<void>;
}
export const WorkspaceContext = createContext<WorkspaceValue | null>(null);
