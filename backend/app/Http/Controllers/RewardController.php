<?php

namespace App\Http\Controllers;

use App\Services\LearningActivityRecorder;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class RewardController extends Controller
{
    private function summary(Request $request, LearningActivityRecorder $recorder): array
    {
        $user = $request->user();
        $start = CarbonImmutable::now(config('rewards.timezone'))->startOfDay();
        $day = $start->toDateString();
        $events = $user->learningActivities()->where('occurred_at', '>=', $start->utc())->where('occurred_at', '<', $start->addDay()->utc())->get();
        $claims = DB::table('reward_claims')->where('user_id', $user->id)->where('day', $day)->pluck('task')->all();
        $tasks = [];
        foreach (config('rewards.tasks') as $id => $definition) {
            $count = match ($id) {
                'review-cards' => $events->where('activity_type', 'flashcard_review')->count(),
                'complete-quiz' => $events->where('activity_type', 'quiz')->count(),
                default => (int) ($events->contains(fn ($event) => $event->activity_type === 'daily_task' && str_starts_with($event->source_id, $id.':')) || ($id === 'create-card' ? $user->flashcards() : $user->studyMaterials()->whereIn('type', ['pdf', 'txt', 'pptx', 'docx']))->where('created_at', '>=', $start->utc())->where('created_at', '<', $start->addDay()->utc())->exists()),
            };
            $tasks[] = ['id' => $id, ...$definition, 'progress' => min($count, $definition['target']), 'completed' => $count >= $definition['target'], 'claimed' => in_array($id, $claims, true)];
        }
        $owned = DB::table('pet_cosmetics')->where('user_id', $user->id)->pluck('item')->all();
        return ['coins' => (int) $user->fresh()->coins, 'total_xp' => (int) $user->learningActivities()->sum('reward_xp'), 'day' => $day, 'timezone' => config('rewards.timezone'), 'tasks' => $tasks,
            'cosmetics' => collect(config('rewards.cosmetics'))->map(fn ($item, $id) => ['id' => $id, ...$item, 'owned' => $item['cost'] === 0 || in_array($id, $owned, true)])->values()];
    }

    public function index(Request $request, LearningActivityRecorder $recorder)
    {
        return response()->json(['data' => $this->summary($request, $recorder)]);
    }

    public function claim(Request $request, LearningActivityRecorder $recorder)
    {
        $data = $request->validate(['task' => ['required', Rule::in(array_keys(config('rewards.tasks')))], 'coins' => ['missing'], 'user_id' => ['missing'], 'day' => ['missing']]);
        return DB::transaction(function () use ($request, $recorder, $data) {
            $user = $request->user(); $user->newQuery()->whereKey($user->id)->lockForUpdate()->firstOrFail();
            $summary = $this->summary($request, $recorder);
            $task = collect($summary['tasks'])->firstWhere('id', $data['task']);
            if (! $task['completed']) throw ValidationException::withMessages(['task' => 'Complete the learning task before claiming its reward.']);
            if (! $task['claimed']) {
                DB::table('reward_claims')->insert(['user_id' => $user->id, 'task' => $task['id'], 'day' => $summary['day'], 'coins' => $task['coins'], 'created_at' => now(), 'updated_at' => now()]);
                $user->newQuery()->whereKey($user->id)->increment('coins', $task['coins']);
            }
            return response()->json(['data' => $this->summary($request, $recorder)]);
        });
    }

    public function cosmetic(Request $request, LearningActivityRecorder $recorder)
    {
        $data = $request->validate(['item' => ['required', Rule::in([...array_keys(config('rewards.cosmetics')), 'none'])], 'user_id' => ['missing'], 'cost' => ['missing']]);
        return DB::transaction(function () use ($request, $recorder, $data) {
            $user = $request->user(); $locked = $user->newQuery()->whereKey($user->id)->lockForUpdate()->firstOrFail();
            $pet = $user->pet()->lockForUpdate()->firstOrFail();
            if ($data['item'] === 'none') $pet->forceFill(['accessory' => null])->save();
            else {
                $item = config('rewards.cosmetics.'.$data['item']);
                $owned = $item['cost'] === 0 || DB::table('pet_cosmetics')->where('user_id', $user->id)->where('item', $data['item'])->exists();
                if (! $owned) {
                    if ($locked->coins < $item['cost']) throw ValidationException::withMessages(['coins' => 'Earn more coins before unlocking this item.']);
                    $locked->decrement('coins', $item['cost']);
                    DB::table('pet_cosmetics')->insert(['user_id' => $user->id, 'item' => $data['item'], 'cost' => $item['cost'], 'created_at' => now(), 'updated_at' => now()]);
                }
                $pet->forceFill([$item['type'] => $data['item']])->save();
            }
            return response()->json(['data' => $this->summary($request, $recorder)]);
        });
    }
}
