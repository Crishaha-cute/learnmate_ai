import { useCallback, useEffect, useState } from "react";
import { Trophy } from "lucide-react";
import { Link } from "react-router-dom";
import { LeaderboardList, LeaderboardSkeleton } from "../components/LeaderboardComponents";
import { getGlobalLeaderboard } from "../services/leaderboard";
import type { GlobalLeaderboardResponse } from "../types/leaderboard";

export function LeaderboardPage() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<GlobalLeaderboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  const loadLeaderboard = useCallback((selectedPage: number, signal?: AbortSignal) => {
    getGlobalLeaderboard({ period: "all_time", page: selectedPage, perPage: 20 }, signal)
      .then((res) => {
        if (!signal?.aborted) {
          setData(res);
          setError("");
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
    loadLeaderboard(page, controller.signal);
    return () => controller.abort();
  }, [page, retryCount, loadLeaderboard]);

  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <h1>Leaderboards</h1>
        </div>
      </div>

      {error && (
        <section className="study-result mb-6" role="alert">
          <p className="form-error mt-0">{error}</p>
          <button
            type="button"
            className="secondary-button compact"
            onClick={() => {
              setLoading(true);
              setError("");
              setRetryCount((c) => c + 1);
            }}
          >
            Retry
          </button>
        </section>
      )}

      {loading && !data ? (
        <LeaderboardSkeleton />
      ) : data && data.rankings.length === 0 ? (
        <section className="study-result empty-state">
          <Trophy aria-hidden="true" />
          <h2>No rankings yet</h2>
          <p>Complete a quiz or flashcard review session to earn XP and appear on the leaderboard.</p>
          <Link className="text-action" to="/quizzes">
            Start a quiz
          </Link>
        </section>
      ) : data ? (
        <LeaderboardList
          rankings={data.rankings}
          page={data.meta.current_page}
          lastPage={data.meta.last_page}
          total={data.meta.total}
          onPageChange={setPage}
        />
      ) : null}
    </div>
  );
}
