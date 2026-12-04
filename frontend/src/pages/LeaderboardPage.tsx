import { useCallback, useEffect, useState } from "react";
import { Trophy } from "lucide-react";
import { Link } from "react-router-dom";
import {
  LEADERBOARD_PERIODS,
  LeaderboardFilters,
  LeaderboardHeader,
  LeaderboardList,
  LeaderboardPodium,
  LeaderboardSkeleton,
  MyRankingCard,
} from "../components/LeaderboardComponents";
import { getGlobalLeaderboard } from "../services/leaderboard";
import type { GlobalLeaderboardResponse, LeaderboardPeriod } from "../types/leaderboard";

export function LeaderboardPage() {
  const [period, setPeriod] = useState<LeaderboardPeriod>("all_time");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<GlobalLeaderboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  const loadLeaderboard = useCallback((selectedPeriod: LeaderboardPeriod, selectedPage: number, signal?: AbortSignal) => {
    setLoading(true);
    setError("");
    getGlobalLeaderboard({ period: selectedPeriod, page: selectedPage, perPage: 20 }, signal)
      .then((res) => {
        if (!signal?.aborted) {
          setData(res);
        }
      })
      .catch((err: unknown) => {
        if (!signal?.aborted) {
          setError(err instanceof Error ? err.message : "Could not load global leaderboard.");
        }
      })
      .finally(() => {
        if (!signal?.aborted) {
          setLoading(false);
        }
      });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadLeaderboard(period, page, controller.signal);
    return () => controller.abort();
  }, [period, page, retryCount, loadLeaderboard]);

  const handlePeriodChange = (next: LeaderboardPeriod) => {
    if (next === period) return;
    setPeriod(next);
    setPage(1);
  };

  const periodLabel = LEADERBOARD_PERIODS.find((p) => p.id === period)?.label ?? "All Time";

  return (
    <div className="page">
      <LeaderboardHeader period={period} lastUpdatedAt={data?.last_updated_at ?? null} />

      <LeaderboardFilters period={period} loading={loading} onChange={handlePeriodChange} />

      {error && (
        <section className="study-result mb-6" role="alert">
          <p className="form-error mt-0">{error}</p>
          <button
            type="button"
            className="secondary-button compact"
            onClick={() => setRetryCount((c) => c + 1)}
          >
            Retry
          </button>
        </section>
      )}

      {loading && !data ? (
        <LeaderboardSkeleton />
      ) : data && data.rankings.length === 0 ? (
        <>
          <MyRankingCard myRanking={data.my_ranking} periodLabel={periodLabel} />
          <section className="study-result empty-state">
            <Trophy aria-hidden="true" />
            <h2>No rankings yet for {periodLabel}</h2>
            <p>Complete a quiz or flashcard review session to earn XP and appear on the leaderboard.</p>
            <Link className="text-action" to="/quizzes">
              Start a quiz
            </Link>
          </section>
        </>
      ) : data ? (
        <>
          <MyRankingCard myRanking={data.my_ranking} periodLabel={periodLabel} />
          <LeaderboardPodium topThree={data.top_three} />
          <LeaderboardList
            rankings={data.rankings}
            page={data.meta.current_page}
            lastPage={data.meta.last_page}
            total={data.meta.total}
            onPageChange={setPage}
          />
        </>
      ) : null}
    </div>
  );
}
