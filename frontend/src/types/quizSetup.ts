export type QuizFormat = "enumeration" | "true_false" | "identification";
export interface QuizSetupDraft {
  materialId: number | null;
  format: QuizFormat | null;
}
