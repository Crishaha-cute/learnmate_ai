import { request } from "./api";
import type { GlobalLeaderboardResponse, LeaderboardPeriod, MyLeaderboardRanking } from "../types/leaderboard";

export function getGlobalLeaderboard(
  params: { period?: LeaderboardPeriod; page?: number; perPage?: number } = {},
  signal?: AbortSignal
) {
  const query = new URLSearchParams();
  if (params.period) query.set("period", params.period);
  if (params.page) query.set("page", String(params.page));
  if (params.perPage) query.set("per_page", String(params.perPage));
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request<GlobalLeaderboardResponse>(`/api/leaderboard${suffix}`, { signal });
}

export function getMyLeaderboardRanking(period: LeaderboardPeriod = "all_time") {
  return request<{ period: LeaderboardPeriod; last_updated_at: string; my_ranking: MyLeaderboardRanking }>(
    `/api/leaderboard/me?period=${encodeURIComponent(period)}`
  );
}
