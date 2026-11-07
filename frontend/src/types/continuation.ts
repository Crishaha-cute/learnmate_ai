import type { Flashcard } from "./workspace";
import type { LearningSession } from "./progress";

export interface ContinuingActivity {
  id: string;
  title: string;
  type: "quiz" | "flashcards";
  completed: number;
  total: number;
  progress_percent: number;
  last_accessed_at: string;
  completed_at: string | null;
  resume_url: string;
}
export interface ActivityList {
  data: ContinuingActivity[];
  meta: { current_page: number; last_page: number; total: number };
}
export interface ContinuingSession extends ContinuingActivity {
  question?: string;
  options?: string[];
  answer?: number | null;
  result?: LearningSession["result"];
  card?: Flashcard | null;
  revealed?: boolean;
  position?: number;
  available?: number;
}
export type SessionAction = { action: "answer"; answer: number } | { action: "reveal" | "hide" | "review" | "previous" | "next"; card_id: string };
