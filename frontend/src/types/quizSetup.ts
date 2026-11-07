export type QuizFormat = "enumeration" | "true_false" | "identification" | "multiple_choice";
export type QuizDifficulty = "easy" | "medium" | "hard";
export interface QuizSetupDraft {
  materialId: number | null;
  format: QuizFormat | null;
  formats?: QuizFormat[];
  difficulty: QuizDifficulty;
  itemCount: number;
}
