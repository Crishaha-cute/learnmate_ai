import { request } from "./api";
import type { ActivityCalendarData, LearningSession, PracticeQuiz } from "../types/progress";
import type { Flashcard, StudySession } from "../types/workspace";

export const activityUpdated = () => window.dispatchEvent(new Event("learnmate:activity-updated"));
export const getActivityCalendar = (signal?: AbortSignal) => request<{ success: boolean; data: ActivityCalendarData }>("/api/progress/activity-calendar?days=365", { signal });
export const setStudyTimezone = (timezone: string) => request("/api/progress/timezone", { method: "PATCH", body: JSON.stringify({ timezone }) });
export const listFlashcards = () => request<{ data: Flashcard[] }>("/api/flashcards");
export const listStudyReviews = () => request<{ data: StudySession[] }>("/api/learning-sessions");
export async function ensureFlashcard(card: Flashcard): Promise<Flashcard> {
  const response = await request<{ data: Flashcard; created: boolean }>("/api/flashcards", { method: "POST", body: JSON.stringify({ id: card.id, front: card.front, back: card.back }) });
  if (response.created) activityUpdated();
  return response.data;
}
export async function saveFlashcard(card: Flashcard): Promise<Flashcard> {
  const saved = await ensureFlashcard(card);
  if (saved.front === card.front && saved.back === card.back) return saved;
  return (await request<{ data: Flashcard }>(`/api/flashcards/${encodeURIComponent(card.id)}`, { method: "PATCH", body: JSON.stringify({ front: card.front, back: card.back }) })).data;
}
export const deleteFlashcard = (id: string) => request<void>(`/api/flashcards/${encodeURIComponent(id)}`, { method: "DELETE" });
export async function beginStudySession(sourceType: "flashcard" | "study_material", sourceId: string): Promise<LearningSession> {
  return (await request<{ data: LearningSession }>("/api/learning-sessions", { method: "POST", body: JSON.stringify({ source_type: sourceType, source_id: sourceId }) })).data;
}
export async function revealStudySession(id: string): Promise<LearningSession> {
  return (await request<{ data: LearningSession }>(`/api/learning-sessions/${encodeURIComponent(id)}/reveal`, { method: "POST" })).data;
}
export async function completeStudySession(id: string): Promise<LearningSession> {
  const response = await request<{ data: LearningSession }>(`/api/learning-sessions/${encodeURIComponent(id)}/complete`, { method: "POST" });
  activityUpdated();
  return response.data;
}
export const startPracticeQuiz = () => request<{ data: PracticeQuiz }>("/api/practice-quiz/start", { method: "POST" });
export const checkPracticeAnswer = (answer: number) => request<{ data: NonNullable<LearningSession["result"]> }>("/api/practice-quiz/check", { method: "POST", body: JSON.stringify({ answer }) });
export async function completePracticeQuiz(id: string, answer: number): Promise<LearningSession> {
  const response = await request<{ data: LearningSession }>(`/api/practice-quiz/${encodeURIComponent(id)}/complete`, { method: "POST", body: JSON.stringify({ answer }) });
  activityUpdated();
  return response.data;
}
