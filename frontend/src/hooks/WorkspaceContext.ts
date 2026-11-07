import { createContext } from "react";
import type { DailyTaskId, Workspace } from "../types/workspace";
import type { ActivityCalendarData, LearningSession } from "../types/progress";
import type { RewardData } from "../types/rewards";

export interface WorkspaceValue {
  workspace: Workspace;
  error: string;
  update: (change: (current: Workspace) => Workspace) => boolean;
  startStudy: (sourceId: string) => Promise<LearningSession>;
  revealStudy: (sourceId: string) => Promise<boolean>;
  completeStudy: (sourceId: string, title: string) => Promise<boolean>;
  claimTask: (taskId: DailyTaskId | string) => Promise<boolean>;
  rewards: RewardData | null;
  rewardsError: string;
  refreshRewards: () => Promise<void>;
  day: string;
  libraryLoading: boolean;
  libraryError: string;
  refreshMaterials: () => Promise<void>;
  calendar: ActivityCalendarData | null;
  calendarLoading: boolean;
  calendarError: string;
  refreshCalendar: () => Promise<void>;
  studyLoading: boolean;
  studyError: string;
  refreshStudyData: () => Promise<void>;
}
export const WorkspaceContext = createContext<WorkspaceValue | null>(null);
