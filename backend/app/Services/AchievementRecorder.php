<?php

namespace App\Services;

use App\Models\User;
use App\Models\UserAchievement;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Schema;

class AchievementRecorder
{
    /**
     * Evaluate, persist, and return all achievement milestones for a user.
     *
     * @param  array{longest_streak?: int, seven_day_streak_date?: string|null, timezone?: string}|null  $calendarContext
     * @return list<array{key: string, title: string, description: string, progress: int, goal: int, unlocked: bool, unlocked_at: string|null}>
     */
    public function syncForUser(User $user, ?array $calendarContext = null): array
    {
        $reviewsCount = $user->learningSessions()
            ->whereIn('activity_type', ['flashcard_review', 'study_session'])
            ->whereNotNull('completed_at')
            ->count();

        $quizzesCount = $user->learningActivities()
            ->where('activity_type', 'quiz')
            ->count();

        $totalXp = (int) $user->learningActivities()->sum('reward_xp');

        $materialsCount = $user->studyMaterials()->count();

        $longestStreak = $calendarContext['longest_streak'] ?? $this->computeLongestStreak($user);
        $sevenDayDate = $calendarContext['seven_day_streak_date'] ?? null;

        $definitions = [
            [
                'key' => 'first_review',
                'title' => 'First review',
                'description' => 'Complete your first study review.',
                'metric' => $reviewsCount,
                'goal' => 1,
                'fallback_unlocked_at' => fn () => $user->learningSessions()
                    ->whereIn('activity_type', ['flashcard_review', 'study_session'])
                    ->whereNotNull('completed_at')
                    ->orderBy('completed_at')
                    ->value('completed_at'),
            ],
            [
                'key' => 'review_explorer',
                'title' => 'Review explorer',
                'description' => 'Complete 10 study reviews.',
                'metric' => $reviewsCount,
                'goal' => 10,
                'fallback_unlocked_at' => fn () => $user->learningSessions()
                    ->whereIn('activity_type', ['flashcard_review', 'study_session'])
                    ->whereNotNull('completed_at')
                    ->orderBy('completed_at')
                    ->skip(9)
                    ->value('completed_at'),
            ],
            [
                'key' => 'first_quiz',
                'title' => 'Quiz starter',
                'description' => 'Complete your first quiz.',
                'metric' => $quizzesCount,
                'goal' => 1,
                'fallback_unlocked_at' => fn () => $user->learningActivities()
                    ->where('activity_type', 'quiz')
                    ->orderBy('occurred_at')
                    ->value('occurred_at'),
            ],
            [
                'key' => 'steady_learner',
                'title' => 'Steady learner',
                'description' => 'Build a 7-day study streak.',
                'metric' => $longestStreak,
                'goal' => 7,
                'fallback_unlocked_at' => fn () => $sevenDayDate
                    ? CarbonImmutable::parse($sevenDayDate.' 12:00:00', $calendarContext['timezone'] ?? 'UTC')->utc()
                    : null,
            ],
            [
                'key' => 'xp_collector',
                'title' => 'XP collector',
                'description' => 'Earn 100 learning XP.',
                'metric' => $totalXp,
                'goal' => 100,
                'fallback_unlocked_at' => null,
            ],
            [
                'key' => 'knowledge_builder',
                'title' => 'Knowledge builder',
                'description' => 'Upload 5 study materials.',
                'metric' => $materialsCount,
                'goal' => 5,
                'fallback_unlocked_at' => fn () => $user->studyMaterials()
                    ->orderBy('created_at')
                    ->skip(4)
                    ->value('created_at'),
            ],
        ];

        $canPersist = Schema::hasTable('user_achievements');
        $existing = $canPersist
            ? $user->achievements()->get()->keyBy('achievement_key')
            : collect();

        $results = [];
        foreach ($definitions as $def) {
            $progress = min((int) $def['metric'], $def['goal']);
            $earned = $def['metric'] >= $def['goal'];
            $record = $existing->get($def['key']);
            $unlockedAt = $record?->unlocked_at;

            if ($earned && ! $unlockedAt) {
                $historical = is_callable($def['fallback_unlocked_at']) ? ($def['fallback_unlocked_at'])() : null;
                $unlockedAt = $historical ? CarbonImmutable::parse($historical, 'UTC') : CarbonImmutable::now('UTC');

                if ($canPersist) {
                    $saved = UserAchievement::firstOrCreate(
                        ['user_id' => $user->id, 'achievement_key' => $def['key']],
                        ['unlocked_at' => $unlockedAt],
                    );
                    $unlockedAt = $saved->unlocked_at;
                }
            }

            $results[] = [
                'key' => $def['key'],
                'title' => $def['title'],
                'description' => $def['description'],
                'progress' => $progress,
                'goal' => $def['goal'],
                'unlocked' => $earned || $record !== null,
                'unlocked_at' => $unlockedAt ? CarbonImmutable::parse($unlockedAt)->toISOString() : null,
            ];
        }

        return $results;
    }

    private function computeLongestStreak(User $user): int
    {
        $timezone = app(LearningActivityRecorder::class)->timezone($user);
        $dates = [];
        $events = $user->learningActivities()
            ->select(['occurred_at'])
            ->where('occurred_at', '<=', CarbonImmutable::now('UTC'))
            ->orderBy('occurred_at')
            ->toBase()
            ->cursor();

        foreach ($events as $event) {
            $dates[CarbonImmutable::parse($event->occurred_at, 'UTC')->setTimezone($timezone)->toDateString()] = true;
        }

        ksort($dates);
        $longest = 0;
        $run = 0;
        $previous = null;
        foreach (array_keys($dates) as $date) {
            $day = CarbonImmutable::parse($date, $timezone);
            $run = $previous && $previous->addDay()->toDateString() === $date ? $run + 1 : 1;
            $longest = max($longest, $run);
            $previous = $day;
        }

        return $longest;
    }
}
