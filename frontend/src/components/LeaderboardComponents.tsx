import { Award, ChevronLeft, ChevronRight, Clock, Crown, Flame, Medal, Sparkles, Star, Trophy, Users } from "lucide-react";
import type { LeaderboardEntry, LeaderboardPeriod, MyLeaderboardRanking } from "../types/leaderboard";

export const LEADERBOARD_PERIODS: { id: LeaderboardPeriod; label: string }[] = [
  { id: "all_time", label: "All Time" },
  { id: "this_month", label: "This Month" },
  { id: "this_week", label: "This Week" },
  { id: "today", label: "Today" },
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "L";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function petEmoji(species: string | undefined): string {
  switch (species) {
    case "dragon":
      return "🐉";
    case "cat":
      return "🐱";
    case "owl":
      return "🦉";
    case "fox":
      return "🦊";
    default:
      return "✨";
  }
}

function formatUpdatedAt(iso: string | null): string {
  if (!iso) return "Just now";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Just now";
  return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

export function LeaderboardHeader({
  period,
  lastUpdatedAt,
}: {
  period: LeaderboardPeriod;
  lastUpdatedAt: string | null;
}) {
  const periodLabel = LEADERBOARD_PERIODS.find((p) => p.id === period)?.label ?? "All Time";

  return (
    <div className="page-heading flex-wrap gap-3">
      <div>
        <div className="flex flex-wrap items-center gap-2 mb-1">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-violet-100 text-violet-800 text-xs font-semibold">
            <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{periodLabel}</span>
          </span>
          {lastUpdatedAt && (
            <span className="inline-flex items-center gap-1 text-xs text-slate-500">
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Updated {formatUpdatedAt(lastUpdatedAt)}</span>
            </span>
          )}
        </div>
        <h1>Global Leaderboard</h1>
        <p>See how you rank among learners across LearnMate AI.</p>
      </div>
    </div>
  );
}

export function LeaderboardFilters({
  period,
  loading,
  onChange,
}: {
  period: LeaderboardPeriod;
  loading: boolean;
  onChange: (next: LeaderboardPeriod) => void;
}) {
  return (
    <div
      className="inline-flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-white border border-violet-100 shadow-xs mb-6"
      role="tablist"
      aria-label="Leaderboard timeframe"
    >
      {LEADERBOARD_PERIODS.map((item) => {
        const active = period === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            disabled={loading}
            onClick={() => onChange(item.id)}
            className={`min-h-[38px] px-4 py-1.5 rounded-xl text-sm font-semibold border-0 cursor-pointer transition-colors ${
              active
                ? "bg-violet-600 text-white shadow-xs"
                : "bg-transparent text-slate-600 hover:bg-violet-50 hover:text-violet-800"
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

export function MyRankingCard({
  myRanking,
  periodLabel,
}: {
  myRanking: MyLeaderboardRanking;
  periodLabel: string;
}) {
  if (!myRanking.eligible) {
    return (
      <section className="p-4 sm:p-5 rounded-2xl border border-violet-200 bg-white shadow-xs mb-6" aria-label="Your standing">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-violet-100 text-violet-700 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="m-0 text-sm font-bold text-slate-900">Your Standing</h2>
            <p className="m-0 mt-1 text-sm text-slate-600">
              {myRanking.reason ?? "Teacher accounts are not ranked on the student XP leaderboard."}
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      className="p-4 sm:p-5 rounded-2xl border border-violet-200 bg-white shadow-xs mb-6"
      aria-label="Your current ranking"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-violet-600 text-white font-bold text-lg flex items-center justify-center shrink-0 shadow-xs">
            #{myRanking.rank ?? "—"}
          </div>
          <div className="min-w-0">
            <span className="text-xs font-semibold uppercase tracking-wide text-violet-700">
              Your Standing · {periodLabel}
            </span>
            <h2 className="m-0 text-base sm:text-lg font-bold text-slate-900 truncate">
              {myRanking.display_name}
            </h2>
            {myRanking.pet && (
              <p className="m-0 text-xs text-slate-500">
                {petEmoji(myRanking.pet.species)} {myRanking.pet.name} · Lv. {myRanking.level ?? 1}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:items-center gap-3 sm:gap-5 pt-3 sm:pt-0 border-t sm:border-t-0 border-violet-100">
          <div>
            <span className="block text-[11px] font-semibold uppercase text-slate-400">XP ({periodLabel})</span>
            <strong className="text-base font-bold text-slate-900 tabular-nums">
              {myRanking.total_xp.toLocaleString()} XP
            </strong>
          </div>
          <div>
            <span className="block text-[11px] font-semibold uppercase text-slate-400">Level</span>
            <strong className="text-base font-bold text-slate-900 tabular-nums">
              Lv. {myRanking.level ?? 1}
            </strong>
          </div>
          <div>
            <span className="block text-[11px] font-semibold uppercase text-slate-400">Streak</span>
            <strong className="inline-flex items-center gap-1 text-base font-bold text-slate-900 tabular-nums">
              <Flame className="w-4 h-4 text-amber-500" aria-hidden="true" />
              {myRanking.current_streak}d
            </strong>
          </div>
          <div>
            <span className="block text-[11px] font-semibold uppercase text-slate-400">Next Rank</span>
            <strong className="text-sm font-semibold text-violet-700 tabular-nums">
              {myRanking.rank === 1
                ? "Top #1!"
                : myRanking.xp_to_next_rank !== null
                ? `${myRanking.xp_to_next_rank.toLocaleString()} XP away`
                : "—"}
            </strong>
          </div>
        </div>
      </div>
    </section>
  );
}

function PodiumCard({
  entry,
  place,
}: {
  entry: LeaderboardEntry;
  place: 1 | 2 | 3;
}) {
  const isFirst = place === 1;
  const medalConfig =
    place === 1
      ? { label: "1st", badge: "bg-amber-100 text-amber-800 border-amber-200", ring: "border-amber-300 bg-amber-50/30", Icon: Crown }
      : place === 2
      ? { label: "2nd", badge: "bg-slate-100 text-slate-700 border-slate-200", ring: "border-slate-200 bg-white", Icon: Medal }
      : { label: "3rd", badge: "bg-orange-100 text-orange-800 border-orange-200", ring: "border-orange-200 bg-white", Icon: Award };

  const MedalIcon = medalConfig.Icon;

  return (
    <article
      className={`rounded-2xl border p-4 sm:p-5 flex flex-col items-center text-center shadow-xs transition-shadow ${medalConfig.ring} ${
        isFirst ? "md:-mt-3 md:pb-6 shadow-sm" : ""
      } ${entry.is_current_user ? "ring-2 ring-violet-500/40" : ""}`}
    >
      <span
        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-xs font-bold mb-3 ${medalConfig.badge}`}
      >
        <MedalIcon className="w-3.5 h-3.5" aria-hidden="true" />
        <span>#{entry.rank} · {medalConfig.label}</span>
      </span>

      <div
        className={`${
          isFirst ? "w-16 h-16 text-lg bg-violet-600 text-white" : "w-13 h-13 text-base bg-violet-100 text-violet-800"
        } rounded-full font-bold flex items-center justify-center mb-2.5`}
      >
        {getInitials(entry.display_name)}
      </div>

      <h3 className="m-0 text-sm sm:text-base font-bold text-slate-900 max-w-full truncate">
        {entry.display_name}
        {entry.is_current_user && <span className="ml-1.5 text-xs font-semibold text-violet-700">(You)</span>}
      </h3>

      {entry.pet ? (
        <p className="m-0 mt-1 text-xs text-slate-500 truncate max-w-full">
          {petEmoji(entry.pet.species)} {entry.pet.name} · Lv. {entry.level}
        </p>
      ) : (
        <p className="m-0 mt-1 text-xs text-slate-500">Level {entry.level}</p>
      )}

      <div className="mt-3 pt-3 border-t border-slate-100 w-full flex items-center justify-center gap-3">
        <span className="inline-flex items-center gap-1 text-sm font-bold text-violet-700 tabular-nums">
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          {entry.total_xp.toLocaleString()} XP
        </span>
        <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 tabular-nums">
          <Flame className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
          {entry.current_streak}d
        </span>
      </div>
    </article>
  );
}

export function LeaderboardPodium({ topThree }: { topThree: LeaderboardEntry[] }) {
  if (topThree.length === 0) return null;

  const first = topThree[0];
  const second = topThree[1];
  const third = topThree[2];

  return (
    <section className="mb-6" aria-label="Top 3 learners podium">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4 items-end">
        <div className="order-2 md:order-1">
          {second && <PodiumCard entry={second} place={2} />}
        </div>
        <div className="order-1 md:order-2">
          {first && <PodiumCard entry={first} place={1} />}
        </div>
        <div className="order-3">
          {third && <PodiumCard entry={third} place={3} />}
        </div>
      </div>
    </section>
  );
}

export function LeaderboardRow({ entry }: { entry: LeaderboardEntry }) {
  return (
    <tr className={entry.is_current_user ? "bg-violet-50/70" : "hover:bg-slate-50/80"}>
      <td className="px-4 py-3 font-bold text-slate-900 tabular-nums whitespace-nowrap">
        #{entry.rank}
      </td>
      <td className="px-4 py-3 min-w-[180px]">
        <div className="flex items-center gap-3">
          <div
            className={`w-9 h-9 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${
              entry.is_current_user ? "bg-violet-600 text-white" : "bg-violet-100 text-violet-800"
            }`}
          >
            {getInitials(entry.display_name)}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-semibold text-slate-900 truncate">{entry.display_name}</span>
              {entry.is_current_user && (
                <span className="px-1.5 py-0.5 rounded-md bg-violet-600 text-white text-[10px] font-bold">
                  You
                </span>
              )}
            </div>
            {entry.pet && (
              <span className="text-xs text-slate-500">
                {petEmoji(entry.pet.species)} {entry.pet.name}
              </span>
            )}
          </div>
        </div>
      </td>
      <td className="px-4 py-3 text-sm text-slate-700 whitespace-nowrap">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold">
          <Star className="w-3 h-3 text-violet-600" aria-hidden="true" />
          Lv. {entry.level}
        </span>
      </td>
      <td className="px-4 py-3 text-sm text-slate-700 whitespace-nowrap tabular-nums">
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700">
          <Flame className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
          {entry.current_streak} day{entry.current_streak === 1 ? "" : "s"}
        </span>
      </td>
      <td className="px-4 py-3 text-right font-bold text-violet-700 whitespace-nowrap tabular-nums">
        {entry.total_xp.toLocaleString()} XP
      </td>
    </tr>
  );
}

export function LeaderboardList({
  rankings,
  page,
  lastPage,
  total,
  onPageChange,
}: {
  rankings: LeaderboardEntry[];
  page: number;
  lastPage: number;
  total: number;
  onPageChange: (nextPage: number) => void;
}) {
  return (
    <section className="rounded-2xl border border-violet-100 bg-white shadow-xs overflow-hidden" aria-label="Complete rankings">
      <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-3.5 border-b border-violet-100">
        <h2 className="m-0 text-sm sm:text-base font-bold text-slate-900">Complete Rankings</h2>
        <span className="text-xs font-medium text-slate-500">{total.toLocaleString()} learners</span>
      </div>

      <div className="md:hidden divide-y divide-slate-100">
        {rankings.map((entry) => (
          <div
            key={entry.user_id}
            className={`p-3.5 space-y-2 ${entry.is_current_user ? "bg-violet-50/70" : ""}`}
          >
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-sm font-bold text-slate-900 tabular-nums shrink-0">
                  #{entry.rank}
                </span>
                <div
                  className={`w-8 h-8 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${
                    entry.is_current_user ? "bg-violet-600 text-white" : "bg-violet-100 text-violet-800"
                  }`}
                >
                  {getInitials(entry.display_name)}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-sm font-semibold text-slate-900 break-words">
                      {entry.display_name}
                    </span>
                    {entry.is_current_user && (
                      <span className="px-1.5 py-0.5 rounded-md bg-violet-600 text-white text-[10px] font-bold shrink-0">
                        You
                      </span>
                    )}
                  </div>
                  {entry.pet && (
                    <span className="block text-xs text-slate-500 break-words">
                      {petEmoji(entry.pet.species)} {entry.pet.name}
                    </span>
                  )}
                </div>
              </div>
              <span className="text-sm font-bold text-violet-700 tabular-nums shrink-0">
                {entry.total_xp.toLocaleString()} XP
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 font-semibold">
                <Star className="w-3 h-3 text-violet-600" aria-hidden="true" />
                Lv. {entry.level}
              </span>
              <span className="inline-flex items-center gap-1 font-semibold tabular-nums">
                <Flame className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
                {entry.current_streak} day{entry.current_streak === 1 ? "" : "s"}
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-500 bg-slate-50/70">
              <th className="px-4 py-2.5">Rank</th>
              <th className="px-4 py-2.5">Learner</th>
              <th className="px-4 py-2.5">Level</th>
              <th className="px-4 py-2.5">Streak</th>
              <th className="px-4 py-2.5 text-right">XP</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rankings.map((entry) => (
              <LeaderboardRow key={entry.user_id} entry={entry} />
            ))}
          </tbody>
        </table>
      </div>

      {lastPage > 1 && (
        <nav className="flex items-center justify-between gap-2 px-4 sm:px-5 py-3 border-t border-slate-100" aria-label="Leaderboard pages">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            className="secondary-button compact"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            <span>Previous</span>
          </button>
          <span className="text-xs font-semibold text-slate-600">
            Page {page} of {lastPage}
          </span>
          <button
            type="button"
            disabled={page >= lastPage}
            onClick={() => onPageChange(page + 1)}
            className="secondary-button compact"
          >
            <span>Next</span>
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </nav>
      )}
    </section>
  );
}

export function LeaderboardSkeleton() {
  return (
    <div className="space-y-5" aria-label="Loading leaderboard">
      <div className="h-24 rounded-2xl bg-violet-50 animate-pulse" />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="h-44 rounded-2xl bg-violet-50 animate-pulse" />
        <div className="h-48 rounded-2xl bg-violet-50 animate-pulse" />
        <div className="h-44 rounded-2xl bg-violet-50 animate-pulse" />
      </div>
      <div className="h-64 rounded-2xl bg-violet-50 animate-pulse" />
    </div>
  );
}
