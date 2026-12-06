import { request, ApiError } from "./api";
import { activityUpdated } from "./progress";
import type { QuizDifficulty, QuizFormat } from "../types/quizSetup";
import type { StudyMaterial } from "../types/library";

const post = <T,>(path: string, body: unknown) => request<T>(path, { method: "POST", body: JSON.stringify(body), signal: AbortSignal.timeout(120000) });
export const aiError = (error: unknown) => error instanceof ApiError && Object.keys(error.errors).length ? Object.values(error.errors).flat().join(" ") : error instanceof Error ? error.message : "Could not complete this request.";
export const generateQuiz = (materialId: number, formats: QuizFormat[], difficulty: QuizDifficulty, count: number) => post<{ data: { session_id: string } }>("/api/ai/quizzes", { material_id: materialId, formats, difficulty, count });
export async function generateFlashcards(materialId: number, count: number) {
  const result = await post<{ data?: { deckId?: string | null }[]; deck_id?: string; deck_title?: string }>("/api/ai/flashcards", { material_id: materialId, count });
  activityUpdated();
  return result;
}
export const askAssistant = (question: string, materialId?: number, history: { role: string; text: string }[] = []) => request<{ data: { answer: string; sources: { id: number; title: string }[] } }>("/api/ai/assistant", { method: "POST", skipLoading: true, body: JSON.stringify({ question, material_id: materialId, history }), signal: AbortSignal.timeout(120000) });
export const extractScannedText = (id: number) => post<{ data: StudyMaterial }>(`/api/study-materials/${id}/ocr`, {});

export interface GeneratedQuestion { type: QuizFormat; prompt: string; options: string[]; answers?: string[]; explanation?: string }
export interface GeneratedSession {
  id: string; title: string; questions: GeneratedQuestion[]; answers: Record<string, string>; position: number; completed_at: string | null;
  result: { score: number; total: number; questions: { correct: boolean; answer: string; expected: string[]; explanation: string }[] } | null;
  feedback?: { correct: boolean } | null;
}
export const getGeneratedSession = (id: string) => request<{ data: GeneratedSession }>(`/api/generated-quiz-sessions/${encodeURIComponent(id)}`);
export const saveGeneratedAnswer = (id: string, position: number, answer?: string, nextPosition?: number) => request<{ data: GeneratedSession }>(`/api/generated-quiz-sessions/${encodeURIComponent(id)}`, { method: "PATCH", skipLoading: true, body: JSON.stringify({ position, ...(answer === undefined ? {} : { answer }), ...(nextPosition === undefined ? {} : { next_position: nextPosition }) }) });
export async function finishGeneratedQuiz(id: string) {
  const result = await post<{ data: GeneratedSession }>(`/api/generated-quiz-sessions/${encodeURIComponent(id)}/complete`, {}); activityUpdated(); return result;
}
