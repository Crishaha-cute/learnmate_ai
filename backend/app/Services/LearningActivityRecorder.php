<?php

namespace App\Services;

use App\Models\LearningActivity;
use App\Models\LearningSession;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

class LearningActivityRecorder
{
    public function timezone(User $user): string
    {
        return in_array($user->timezone, timezone_identifiers_list(), true)
            ? $user->timezone : config('learning.timezone');
    }

    public function date(User $user): string
    {
        return CarbonImmutable::now($this->timezone($user))->toDateString();
    }

    public function record(User $user, string $type, string $sourceType, string $sourceId): LearningActivity
    {
        // Unique completion identity handles retries and concurrent requests.
        return $user->learningActivities()->firstOrCreate(
            ['activity_type' => $type, 'source_type' => $sourceType, 'source_id' => $sourceId],
            ['occurred_at' => CarbonImmutable::now('UTC')],
        );
    }

    public function dailyTask(User $user, string $task): void
    {
        // Called only from successful server-owned learning workflows, never reward claims.
        $this->record($user, 'daily_task', 'daily_task', $task.':'.$this->date($user));
    }

    public function completedSession(User $user, LearningSession $session): void
    {
        $type = $session->activity_type === 'generated_quiz' ? 'quiz' : $session->activity_type;
        $event = $this->record($user, $type, 'learning_session', $session->id);
        if ($event->wasRecentlyCreated && isset(config('rewards.xp')[$type])) {
            DB::transaction(function () use ($user, $type, $event) {
                $user->newQuery()->whereKey($user->id)->lockForUpdate()->firstOrFail();
                $pet = $user->pet()->lockForUpdate()->first();
                if (! $pet) return;
                $start = CarbonImmutable::now(config('rewards.timezone'))->startOfDay();
                $earned = $user->learningActivities()->where('occurred_at', '>=', $start->utc())->where('occurred_at', '<', $start->addDay()->utc())->sum('reward_xp');
                $xp = min(config('rewards.xp')[$type], max(0, config('rewards.daily_xp_limit') - $earned));
                $total = $pet->xp + $xp;
                $pet->forceFill(['xp' => $total % 100, 'level' => $pet->level + intdiv($total, 100)])->save();
                $event->update(['reward_xp' => $xp]);
            });
        }
        if ($session->activity_type === 'flashcard_review') {
            $count = $user->learningSessions()->where('activity_type', 'flashcard_review')
                ->where('activity_date', $this->date($user))->whereNotNull('completed_at')->count();
            if ($count >= config('learning.daily_card_reviews')) {
                $this->dailyTask($user, 'review-cards');
            }
        }
        app(AchievementRecorder::class)->syncForUser($user);
    }
}
