import { request } from "./api";
import { activityUpdated } from "./progress";
import type { ActivityList, ContinuingSession, SessionAction } from "../types/continuation";

export const listContinuingActivities = (perPage = 2, page = 1, signal?: AbortSignal) => request<ActivityList>(`/api/learning-sessions/continue?per_page=${perPage}&page=${page}`, { signal });
export const getContinuingSession = (id: string, signal?: AbortSignal) => request<{ data: ContinuingSession }>(`/api/learning-sessions/${encodeURIComponent(id)}`, { signal });
export const startCardSet = (cardId?: string) => request<{ data: ContinuingSession }>("/api/learning-sessions/flashcards", { method: "POST", body: JSON.stringify(cardId ? { card_id: cardId } : {}) });
export async function updateContinuingSession(id: string, action: SessionAction) {
  const response = await request<{ data: ContinuingSession }>(`/api/learning-sessions/${encodeURIComponent(id)}`, { method: "PATCH", skipLoading: true, body: JSON.stringify(action) });
  if (action.action === "review") activityUpdated();
  return response;
}
