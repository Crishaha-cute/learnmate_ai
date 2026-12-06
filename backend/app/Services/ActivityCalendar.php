<?php

namespace App\Services;

use App\Models\User;
use Carbon\CarbonImmutable;

class ActivityCalendar
{
    public function forUser(User $user, int $days): array
    {
        $timezone = app(LearningActivityRecorder::class)->timezone($user);
        $today = CarbonImmutable::now($timezone)->startOfDay();
        $start = $today->subDays($days - 1);
        $fields = ['quiz' => 'quizzes', 'flashcard_review' => 'flashcard_reviews', 'daily_task' => 'daily_tasks', 'study_session' => 'study_sessions'];
        $empty = ['quizzes' => 0, 'flashcard_reviews' => 0, 'daily_tasks' => 0, 'study_sessions' => 0];
        $daily = [];
        // One indexed, streaming query; timezone conversion needs no MySQL timezone tables.
        // All history is needed for the longest streak. Only per-day totals stay in memory.
        $events = $user->learningActivities()->select(['activity_type', 'occurred_at'])
            ->where('occurred_at', '<=', CarbonImmutable::now('UTC'))->orderBy('occurred_at')->toBase()->cursor();
        foreach ($events as $event) {
            if (! isset($fields[$event->activity_type])) {
                continue;
            }
            $date = CarbonImmutable::parse($event->occurred_at, 'UTC')->setTimezone($timezone)->toDateString();
            $daily[$date] ??= $empty;
            $daily[$date][$fields[$event->activity_type]]++;
        }
        ksort($daily);
        $longest = 0;
        $run = 0;
        $previous = null;
        $sevenDayStreakDate = null;
        foreach (array_keys($daily) as $date) {
            $day = CarbonImmutable::parse($date, $timezone);
            $run = $previous && $previous->addDay()->toDateString() === $date ? $run + 1 : 1;
            $longest = max($longest, $run);
            if ($run >= 7 && $sevenDayStreakDate === null) {
                $sevenDayStreakDate = $date;
            }
            $previous = $day;
        }
        $cursor = isset($daily[$today->toDateString()]) ? $today : $today->subDay();
        $current = 0;
        while (isset($daily[$cursor->toDateString()])) {
            $current++;
            $cursor = $cursor->subDay();
        }
        $thresholds = config('learning.intensity_thresholds');
        $records = [];
        $active = 0;
        for ($date = $start; $date <= $today; $date = $date->addDay()) {
            $counts = $daily[$date->toDateString()] ?? $empty;
            $total = array_sum($counts);
            $level = 0;
            foreach ($thresholds as $index => $minimum) {
                if ($total >= $minimum) {
                    $level = $index;
                }
            }
            $active += $total > 0 ? 1 : 0;
            $records[] = ['date' => $date->toDateString(), 'total_activities' => $total, 'intensity' => $level, ...$counts];
        }

        $totalStudySeconds = 0;
        $sessions = $user->learningSessions()
            ->whereNotNull('started_at')
            ->whereNotNull('completed_at')
            ->select(['started_at', 'completed_at'])
            ->toBase()
            ->cursor();
        foreach ($sessions as $session) {
            $startedAt = CarbonImmutable::parse($session->started_at, 'UTC')->getTimestamp();
            $completedAt = CarbonImmutable::parse($session->completed_at, 'UTC')->getTimestamp();
            $duration = $completedAt - $startedAt;
            if ($duration > 0) {
                $totalStudySeconds += min($duration, 7200);
            }
        }

        $achievements = app(AchievementRecorder::class)->syncForUser($user, [
            'longest_streak' => $longest,
            'seven_day_streak_date' => $sevenDayStreakDate,
            'timezone' => $timezone,
        ]);

        return [
            'timezone' => $timezone, 'start_date' => $start->toDateString(), 'end_date' => $today->toDateString(),
            'total_active_days' => $active, 'current_streak' => $current, 'longest_streak' => $longest,
            'seven_day_streak_date' => $sevenDayStreakDate,
            'total_study_seconds' => $totalStudySeconds,
            'achievements' => $achievements,
            'intensity_thresholds' => $thresholds, 'days' => $records,
        ];
    }
}
