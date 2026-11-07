import type { QuizFormat, QuizSetupDraft } from "../types/quizSetup";

export const quizFormats: { id: QuizFormat; title: string; description: string; answerLabel: string; example: string }[] = [
  { id: "multiple_choice", title: "Multiple Choice", description: "Choose the best answer.", answerLabel: "Choose an answer", example: "Select one answer from four options." },
  { id: "enumeration", title: "Enumeration", description: "List related answers.", answerLabel: "List your answers", example: "List the stages, parts, or key ideas from your lesson." },
  { id: "true_false", title: "True or False", description: "Choose true or false.", answerLabel: "Choose true or false", example: "Read a statement from your lesson and check its accuracy." },
  { id: "identification", title: "Identification", description: "Name the matching term.", answerLabel: "Write the correct term", example: "Identify a concept from its definition or description." },
];
const draftKey = (email: string) => `learnmate-quiz-setup:${email.trim().toLowerCase()}`;
export function readQuizSetup(email: string): QuizSetupDraft {
  const defaults: QuizSetupDraft = { materialId: null, format: null, difficulty: "medium", itemCount: 10 };
  try {
    const raw = sessionStorage.getItem(draftKey(email));
    if (!raw) return defaults;
    const saved: unknown = JSON.parse(raw);
    if (!saved || typeof saved !== "object") return defaults;
    const value = saved as Record<string, unknown>;
    return {
      materialId: typeof value.materialId === "number" && Number.isSafeInteger(value.materialId) && value.materialId > 0 ? value.materialId : null,
      format: quizFormats.find(item => item.id === value.format)?.id ?? null,
      formats: Array.isArray(value.formats) ? quizFormats.filter(item => value.formats instanceof Array && value.formats.includes(item.id)).map(item => item.id) : undefined,
      difficulty: value.difficulty === "easy" || value.difficulty === "hard" || value.difficulty === "medium" ? value.difficulty : defaults.difficulty,
      itemCount: typeof value.itemCount === "number" && Number.isInteger(value.itemCount) && value.itemCount >= 1 && value.itemCount <= 100 ? value.itemCount : defaults.itemCount,
    };
  } catch { return defaults; }
}
export function saveQuizSetup(email: string, draft: QuizSetupDraft): void {
  // Preferences only: no document text, generated questions, scores, or credentials.
  sessionStorage.setItem(draftKey(email), JSON.stringify(draft));
}
