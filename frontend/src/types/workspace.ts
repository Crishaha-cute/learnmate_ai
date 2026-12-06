export interface Material {
  id: string;
  title: string;
  kind: "Notes" | "Documents" | "Links";
  content: string;
  fileName?: string;
  createdAt: string;
}
export interface Flashcard { id: string; deckId?: string | null; deckTitle?: string | null; front: string; back: string; createdAt?: string; synced?: boolean; }
export type DailyTaskId = "add-material" | "review-material" | "create-card" | "review-cards" | "feed-pet" | "complete-quiz";
export interface TaskClaim { taskId: DailyTaskId; day: string; coins: number; claimedAt: string; }
export interface StudySession { id: string; title: string; sourceId: string; completedAt: string; }
export interface PetCare { fedAt: string | null; playedAt: string | null; trainedAt: string | null; theme: "lavender" | "rose" | "sky"; }
export interface Workspace {
  materials: Material[];
  cards: Flashcard[];
  sessions: StudySession[];
  dailyGoal: number;
  reminders: boolean;
  petCare: PetCare;
  taskClaims: TaskClaim[];
}
