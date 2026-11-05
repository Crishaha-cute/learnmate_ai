export type QuizFormat = "enumeration" | "true_false" | "identification";
export type QuizDifficulty = "easy" | "medium" | "hard";
export interface QuizSetupDraft {
  materialId: number | null;
  format: QuizFormat | null;
  difficulty: QuizDifficulty;
  itemCount: number;
}
