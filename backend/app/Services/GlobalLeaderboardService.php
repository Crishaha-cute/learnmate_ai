<?php

namespace App\Services;

use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class GlobalLeaderboardService
{
    public const PERIODS = ['all_time', 'today', 'this_week', 'this_month'];

    public function getLeaderboard(User $viewer, string $period = 'all_time', int $page = 1, int $perPage = 20): array
    {
        $period = in_array($period, self::PERIODS, true) ? $period : 'all_time';
        $page = max(1, $page);
        $perPage = min(50, max(1, $perPage));
        $startUtc = $this->periodStartUtc($period);

        $baseQuery = $this->rankedUsersQuery($startUtc);
        $total = (clone $baseQuery)->count();
        $lastPage = max(1, (int) ceil($total / $perPage));
        $offset = ($page - 1) * $perPage;

        $pageRows = (clone $baseQuery)
            ->offset($offset)
            ->limit($perPage)
            ->get();

        $podiumRows = $page === 1
            ? $pageRows->take(3)->values()
            : (clone $baseQuery)->limit(3)->get();

        $userIds = $pageRows->pluck('id')
            ->merge($podiumRows->pluck('id'))
            ->push($viewer->id)
            ->unique()
            ->values();

        $streaks = $this->computeCurrentStreaks($userIds);

        $rankings = $pageRows->values()->map(function ($row, int $idx) use ($offset, $streaks, $viewer) {
            return $this->formatRow($row, $offset + $idx + 1, $streaks[(int) $row->id] ?? 0, (int) $row->id === $viewer->id);
        })->all();

        $topThree = $podiumRows->values()->map(function ($row, int $idx) use ($streaks, $viewer) {
            return $this->formatRow($row, $idx + 1, $streaks[(int) $row->id] ?? 0, (int) $row->id === $viewer->id);
        })->all();

        $myRanking = $this->buildMyRanking($viewer, $startUtc, $streaks[(int) $viewer->id] ?? 0);

        return [
            'period' => $period,
            'last_updated_at' => CarbonImmutable::now('UTC')->toISOString(),
            'top_three' => $topThree,
            'rankings' => $rankings,
            'my_ranking' => $myRanking,
            'meta' => [
                'current_page' => $page,
                'last_page' => $lastPage,
                'per_page' => $perPage,
                'total' => $total,
            ],
        ];
    }

    public function getMyRanking(User $viewer, string $period = 'all_time'): array
    {
        $period = in_array($period, self::PERIODS, true) ? $period : 'all_time';
        $startUtc = $this->periodStartUtc($period);
        $streaks = $this->computeCurrentStreaks(collect([$viewer->id]));

        return [
            'period' => $period,
            'last_updated_at' => CarbonImmutable::now('UTC')->toISOString(),
            'my_ranking' => $this->buildMyRanking($viewer, $startUtc, $streaks[(int) $viewer->id] ?? 0),
        ];
    }

    private function periodStartUtc(string $period): ?string
    {
        $tz = config('rewards.timezone', 'Asia/Manila');
        $now = CarbonImmutable::now($tz);

        return match ($period) {
            'today' => $now->startOfDay()->utc()->toDateTimeString(),
            'this_week' => $now->startOfWeek(CarbonImmutable::MONDAY)->startOfDay()->utc()->toDateTimeString(),
            'this_month' => $now->startOfMonth()->startOfDay()->utc()->toDateTimeString(),
            default => null,
        };
    }

    private function rankedUsersQuery(?string $startUtc)
    {
        $periodSub = DB::table('learning_activities')
            ->selectRaw('user_id, COALESCE(SUM(reward_xp), 0) as period_xp')
            ->when($startUtc !== null, fn ($q) => $q->where('occurred_at', '>=', $startUtc))
            ->groupBy('user_id');

        $allTimeSub = DB::table('learning_activities')
            ->selectRaw('user_id, COALESCE(SUM(reward_xp), 0) as all_time_xp')
            ->groupBy('user_id');

        return DB::table('users')
            ->leftJoinSub($periodSub, 'period_stats', 'period_stats.user_id', '=', 'users.id')
            ->leftJoinSub($allTimeSub, 'all_time_stats', 'all_time_stats.user_id', '=', 'users.id')
            ->leftJoin('pets', 'pets.user_id', '=', 'users.id')
            ->where(function ($q) {
                $q->where('users.role', User::ROLE_STUDENT)
                    ->orWhereNull('users.role');
            })
            ->select([
                'users.id',
                'users.name',
                'users.display_name',
                'pets.species as pet_species',
                'pets.name as pet_name',
                'pets.level as pet_level',
                'pets.theme as pet_theme',
                'pets.accessory as pet_accessory',
                DB::raw('COALESCE(period_stats.period_xp, 0) as period_xp'),
                DB::raw('COALESCE(all_time_stats.all_time_xp, 0) as all_time_xp'),
            ])
            ->orderByDesc('period_xp')
            ->orderByDesc('all_time_xp')
            ->orderByDesc(DB::raw('COALESCE(pets.level, 1)'))
            ->orderBy('users.id');
    }

    private function buildMyRanking(User $viewer, ?string $startUtc, int $streak): array
    {
        $isEligibleStudent = ($viewer->role ?? User::ROLE_STUDENT) === User::ROLE_STUDENT;
        if (! $isEligibleStudent) {
            return [
                'eligible' => false,
                'reason' => 'Teacher accounts are not ranked on the global student XP leaderboard.',
                'rank' => null,
                'total_xp' => 0,
                'all_time_xp' => 0,
                'level' => null,
                'current_streak' => 0,
                'xp_to_next_rank' => null,
                'display_name' => $viewer->display_name ?: $viewer->name,
                'pet' => null,
            ];
        }

        $row = $this->rankedUsersQuery($startUtc)
            ->where('users.id', $viewer->id)
            ->first();

        if (! $row) {
            return [
                'eligible' => true,
                'reason' => null,
                'rank' => null,
                'total_xp' => 0,
                'all_time_xp' => 0,
                'level' => 1,
                'current_streak' => $streak,
                'xp_to_next_rank' => null,
                'display_name' => $viewer->display_name ?: $viewer->name,
                'pet' => null,
            ];
        }

        $myPeriodXp = (int) $row->period_xp;
        $myAllTimeXp = (int) $row->all_time_xp;
        $myLevel = (int) ($row->pet_level ?? 1);
        $myId = (int) $row->id;

        $aheadQuery = $this->rankedUsersQuery($startUtc)
            ->where(function ($q) use ($myPeriodXp, $myAllTimeXp, $myLevel, $myId) {
                $q->whereRaw('COALESCE(period_stats.period_xp, 0) > ?', [$myPeriodXp])
                    ->orWhere(function ($q2) use ($myPeriodXp, $myAllTimeXp) {
                        $q2->whereRaw('COALESCE(period_stats.period_xp, 0) = ?', [$myPeriodXp])
                            ->whereRaw('COALESCE(all_time_stats.all_time_xp, 0) > ?', [$myAllTimeXp]);
                    })
                    ->orWhere(function ($q3) use ($myPeriodXp, $myAllTimeXp, $myLevel) {
                        $q3->whereRaw('COALESCE(period_stats.period_xp, 0) = ?', [$myPeriodXp])
                            ->whereRaw('COALESCE(all_time_stats.all_time_xp, 0) = ?', [$myAllTimeXp])
                            ->whereRaw('COALESCE(pets.level, 1) > ?', [$myLevel]);
                    })
                    ->orWhere(function ($q4) use ($myPeriodXp, $myAllTimeXp, $myLevel, $myId) {
                        $q4->whereRaw('COALESCE(period_stats.period_xp, 0) = ?', [$myPeriodXp])
                            ->whereRaw('COALESCE(all_time_stats.all_time_xp, 0) = ?', [$myAllTimeXp])
                            ->whereRaw('COALESCE(pets.level, 1) = ?', [$myLevel])
                            ->where('users.id', '<', $myId);
                    });
            });

        $aheadCount = (clone $aheadQuery)->count();
        $rank = $aheadCount + 1;

        $xpToNextRank = null;
        if ($rank > 1) {
            $nextAhead = (clone $aheadQuery)
                ->reorder()
                ->orderBy('period_xp')
                ->orderBy('all_time_xp')
                ->orderBy(DB::raw('COALESCE(pets.level, 1)'))
                ->orderByDesc('users.id')
                ->first();

            if ($nextAhead) {
                $xpToNextRank = max(0, (int) $nextAhead->period_xp - $myPeriodXp);
            }
        }

        return [
            'eligible' => true,
            'reason' => null,
            'rank' => $rank,
            'total_xp' => $myPeriodXp,
            'all_time_xp' => $myAllTimeXp,
            'level' => $myLevel,
            'current_streak' => $streak,
            'xp_to_next_rank' => $xpToNextRank,
            'display_name' => $row->display_name ?: $row->name,
            'pet' => $row->pet_species ? [
                'species' => $row->pet_species,
                'name' => $row->pet_name,
                'level' => $myLevel,
                'theme' => $row->pet_theme ?? 'lavender',
                'accessory' => $row->pet_accessory,
            ] : null,
        ];
    }

    /**
     * Batch-compute current study streaks in one query for the given user IDs.
     *
     * @param  Collection<int, int>  $userIds
     * @return array<int, int>
     */
    private function computeCurrentStreaks(Collection $userIds): array
    {
        $ids = $userIds->filter()->unique()->values();
        if ($ids->isEmpty()) {
            return [];
        }

        $timezone = config('rewards.timezone', 'Asia/Manila');
        $today = CarbonImmutable::now($timezone)->startOfDay();
        $yesterday = $today->subDay();

        $rows = DB::table('learning_activities')
            ->whereIn('user_id', $ids)
            ->whereIn('activity_type', ['quiz', 'flashcard_review', 'daily_task', 'study_session'])
            ->select(['user_id', 'occurred_at'])
            ->orderByDesc('occurred_at')
            ->get();

        $daysByUser = [];
        foreach ($rows as $row) {
            $uid = (int) $row->user_id;
            $date = CarbonImmutable::parse($row->occurred_at, 'UTC')->setTimezone($timezone)->toDateString();
            $daysByUser[$uid][$date] = true;
        }

        $streaks = [];
        foreach ($ids as $uid) {
            $uid = (int) $uid;
            $userDays = $daysByUser[$uid] ?? [];
            $cursor = isset($userDays[$today->toDateString()]) ? $today : $yesterday;
            $streak = 0;
            while (isset($userDays[$cursor->toDateString()])) {
                $streak++;
                $cursor = $cursor->subDay();
            }
            $streaks[$uid] = $streak;
        }

        return $streaks;
    }

    private function formatRow(object $row, int $rank, int $streak, bool $isCurrentUser): array
    {
        $displayName = trim((string) ($row->display_name ?: $row->name));
        $level = (int) ($row->pet_level ?? 1);

        return [
            'user_id' => (int) $row->id,
            'rank' => $rank,
            'display_name' => $displayName !== '' ? $displayName : 'Learner',
            'total_xp' => (int) $row->period_xp,
            'all_time_xp' => (int) $row->all_time_xp,
            'level' => $level,
            'current_streak' => $streak,
            'is_current_user' => $isCurrentUser,
            'pet' => $row->pet_species ? [
                'species' => $row->pet_species,
                'name' => $row->pet_name,
                'level' => $level,
                'theme' => $row->pet_theme ?? 'lavender',
                'accessory' => $row->pet_accessory,
            ] : null,
        ];
    }
}
