import type { QuizFormat, QuizSetupDraft } from "../types/quizSetup";

export const quizFormats: { id: QuizFormat; title: string; description: string; answerLabel: string; example: string }[] = [
  { id: "enumeration", title: "Enumeration", description: "Recall a group of related answers.", answerLabel: "List your answers", example: "List the stages, parts, or key ideas from your lesson." },
  { id: "true_false", title: "True or False", description: "Decide whether a statement is correct.", answerLabel: "Choose true or false", example: "Read a statement from your lesson and check its accuracy." },
  { id: "identification", title: "Identification", description: "Name the term that matches a clue.", answerLabel: "Write the correct term", example: "Identify a concept from its definition or description." },
];
const draftKey = (email: string) => `learnmate-quiz-setup:${email.trim().toLowerCase()}`;
export function readQuizSetup(email: string): QuizSetupDraft {
  try {
    const raw = sessionStorage.getItem(draftKey(email));
    if (!raw) return { materialId: null, format: null };
    const saved: unknown = JSON.parse(raw);
    if (!saved || typeof saved !== "object") return { materialId: null, format: null };
    const value = saved as Record<string, unknown>;
    return {
      materialId: typeof value.materialId === "number" && Number.isSafeInteger(value.materialId) && value.materialId > 0 ? value.materialId : null,
      format: quizFormats.find(item => item.id === value.format)?.id ?? null,
    };
  } catch { return { materialId: null, format: null }; }
}
export function saveQuizSetup(email: string, draft: QuizSetupDraft): void {
  // Preferences only: no document text, generated questions, scores, or credentials.
  sessionStorage.setItem(draftKey(email), JSON.stringify(draft));
}
