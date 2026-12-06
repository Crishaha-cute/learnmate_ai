<?php

namespace App\Http\Controllers;

use App\Models\LearningSession;
use App\Models\User;
use App\Services\LearningActivityRecorder;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class LearningContinuationController extends Controller
{
    public function index(Request $request)
    {
        $data = $request->validate(['per_page' => ['sometimes', 'integer', 'between:1,20'], 'page' => ['sometimes', 'integer', 'min:1'], 'user_id' => ['missing']]);
        $sessions = $request->user()->learningSessions()->whereNull('completed_at')
            ->whereIn('activity_type', ['quiz', 'generated_quiz', 'flashcard_deck'])
            ->orderByDesc('updated_at')->orderByDesc('id')->paginate($data['per_page'] ?? 2);

        return response()->json([
            'data' => $sessions->getCollection()->map(fn ($record) => $this->summary($record)),
            'meta' => ['current_page' => $sessions->currentPage(), 'last_page' => $sessions->lastPage(), 'total' => $sessions->total()],
        ]);
    }

    public function startCards(Request $request, LearningActivityRecorder $recorder)
    {
        $data = $request->validate(['card_id' => ['sometimes', 'uuid'], 'user_id' => ['missing']]);

        return DB::transaction(function () use ($request, $recorder, $data) {
            $user = $request->user();
            $user->newQuery()->whereKey($user->id)->lockForUpdate()->firstOrFail();
            $selectedCard = isset($data['card_id'])
                ? $user->flashcards()->where('client_id', $data['card_id'])->firstOrFail()
                : null;

            if ($selectedCard && $selectedCard->deck_id) {
                $ids = $user->flashcards()->where('deck_id', $selectedCard->deck_id)->orderBy('id')->pluck('client_id')->all();
                $deckTitle = $selectedCard->deck_title ?: 'Your flashcards';
            } elseif ($selectedCard) {
                $ids = $user->flashcards()->whereNull('deck_id')->orderBy('id')->pluck('client_id')->all();
                $deckTitle = 'Your flashcards';
            } else {
                $ids = $user->flashcards()->orderBy('id')->pluck('client_id')->all();
                $deckTitle = 'Your flashcards';
            }

            if (! $ids) throw ValidationException::withMessages(['cards' => 'Add a flashcard to start reviewing.']);
            $sourceId = hash('sha256', implode(',', $ids));

            $record = $user->learningSessions()
                ->where('activity_type', 'flashcard_deck')
                ->where('source_id', $sourceId)
                ->whereNull('completed_at')
                ->first();
            if (! $record) {
                $reviewed = $user->learningSessions()->where('activity_type', 'flashcard_review')->where('activity_date', $recorder->date($user))
                    ->whereNotNull('completed_at')->pluck('source_id')->all();
                $reviewed = array_values(array_intersect($ids, $reviewed));
                $remaining = array_values(array_diff($ids, $reviewed));
                $record = $user->learningSessions()->firstOrCreate([
                    'activity_type' => 'flashcard_deck', 'source_type' => 'flashcard_deck', 'source_id' => $sourceId, 'activity_date' => $recorder->date($user),
                ], ['title' => $deckTitle, 'started_at' => CarbonImmutable::now('UTC'), 'progress' => [
                    'card_ids' => $ids, 'reviewed_ids' => $reviewed, 'current_id' => $data['card_id'] ?? ($remaining[0] ?? $ids[0]), 'revealed_id' => null,
                ]]);
            }

            return response()->json(['data' => $this->detail($record, $user)]);
        });
    }

    public function show(Request $request, string $session)
    {
        return DB::transaction(function () use ($request, $session) {
            $request->user()->newQuery()->whereKey($request->user()->id)->lockForUpdate()->firstOrFail();
            $record = $this->owned($request, $session, true);
            // Opening a session updates its real last-accessed time, never its completion count.
            $record->touch();

            return response()->json(['data' => $this->detail($record, $request->user())]);
        });
    }

    public function update(Request $request, string $session, LearningActivityRecorder $recorder)
    {
        $data = $request->validate([
            'action' => ['required', Rule::in(['answer', 'reveal', 'hide', 'review', 'previous', 'next'])],
            'answer' => ['required_if:action,answer', 'integer', 'between:0,'.(count(config('learning.practice_quiz.options')) - 1)],
            'card_id' => ['required_unless:action,answer', 'uuid'],
            'user_id' => ['missing'], 'progress' => ['missing'], 'completed_at' => ['missing'],
        ]);

        return DB::transaction(function () use ($request, $session, $recorder, $data) {
            $user = $request->user();
            $user->newQuery()->whereKey($user->id)->lockForUpdate()->firstOrFail();
            $record = $this->owned($request, $session, true);
            if ($record->completed_at) return response()->json(['data' => $this->detail($record, $user)]);
            $progress = $record->progress ?? [];
            if ($record->activity_type === 'quiz') {
                if ($data['action'] !== 'answer') throw ValidationException::withMessages(['action' => 'Choose a quiz answer.']);
                $progress = ['answer' => $data['answer']];
            } else {
                if ($data['action'] === 'answer') throw ValidationException::withMessages(['action' => 'Choose a flashcard action.']);
                // Reject stale writes from another tab instead of marking the wrong card reviewed.
                if (($progress['current_id'] ?? null) !== $data['card_id']) abort(409, 'This session changed. Reload to continue.');
                $ids = $this->availableIds($record, $user);
                if (! $ids) throw ValidationException::withMessages(['cards' => 'These flashcards are no longer available.']);
                $current = $progress['current_id'];
                if (! in_array($current, $ids, true)) abort(409, 'This card was removed. Reload to continue.');
                if ($data['action'] === 'reveal') {
                    $progress['revealed_id'] = $current;
                } elseif ($data['action'] === 'hide') {
                    $progress['revealed_id'] = null;
                } elseif ($data['action'] === 'review') {
                    if (($progress['revealed_id'] ?? null) !== $current) throw ValidationException::withMessages(['card' => 'Reveal the answer before completing this review.']);
                    if (! in_array($current, $progress['reviewed_ids'], true)) {
                        $this->completeCard($user, $current, $recorder);
                        $progress['reviewed_ids'][] = $current;
                    }
                    $remaining = array_values(array_diff($ids, $progress['reviewed_ids']));
                    $progress['current_id'] = $remaining[0] ?? $current;
                    $progress['revealed_id'] = null;
                    if (! $remaining) $record->completed_at = CarbonImmutable::now('UTC');
                } else {
                    $index = array_search($current, $ids, true);
                    $offset = $data['action'] === 'previous' ? -1 : 1;
                    $progress['current_id'] = $ids[($index + $offset + count($ids)) % count($ids)];
                    $progress['revealed_id'] = null;
                }
            }
            $record->progress = $progress;
            $record->save();

            return response()->json(['data' => $this->detail($record, $user)]);
        });
    }

    private function owned(Request $request, string $id, bool $lock = false): LearningSession
    {
        $query = $request->user()->learningSessions()->whereIn('activity_type', ['quiz', 'flashcard_deck']);
        if ($lock) $query->lockForUpdate();

        return $query->findOrFail($id);
    }

    private function availableIds(LearningSession $record, User $user): array
    {
        return $user->flashcards()->whereIn('client_id', $record->progress['card_ids'] ?? [])->orderBy('id')->pluck('client_id')->all();
    }

    private function completeCard(User $user, string $id, LearningActivityRecorder $recorder): void
    {
        $card = $user->flashcards()->where('client_id', $id)->firstOrFail();
        // Reuse daily review records and their existing completion recorder: no extra XP or activity.
        $review = $user->learningSessions()->firstOrCreate([
            'activity_type' => 'flashcard_review', 'source_type' => 'flashcard', 'source_id' => $id, 'activity_date' => $recorder->date($user),
        ], ['title' => mb_substr($card->front, 0, 200), 'started_at' => CarbonImmutable::now('UTC')]);
        if (! $review->completed_at) {
            $review->update(['revealed_at' => $review->revealed_at ?? CarbonImmutable::now('UTC'), 'completed_at' => CarbonImmutable::now('UTC')]);
            $recorder->completedSession($user, $review);
        }
    }

    private function summary(LearningSession $record): array
    {
        $generated = $record->activity_type === 'generated_quiz';
        $quiz = $record->activity_type === 'quiz' || $generated;
        $ids = $quiz ? [] : $this->availableIds($record, $record->user);
        $total = $generated ? count($record->user->generatedQuizzes()->findOrFail($record->source_id)->questions) : ($quiz ? 1 : count($ids));
        $done = $generated ? count(array_filter($record->progress['answers'] ?? [], fn ($answer) => trim($answer) !== '')) : ($quiz ? (int) (bool) $record->completed_at : count(array_intersect($ids, $record->progress['reviewed_ids'] ?? [])));

        return [
            'id' => $record->id, 'title' => $record->title, 'type' => $quiz ? 'quiz' : 'flashcards',
            'completed' => $done, 'total' => $total, 'progress_percent' => $total ? (int) floor($done / $total * 100) : ($record->completed_at ? 100 : 0),
            'last_accessed_at' => $record->updated_at->toISOString(), 'completed_at' => $record->completed_at?->toISOString(),
            'resume_url' => ($generated ? '/quiz/' : '/learning/').$record->id,
        ];
    }

    private function detail(LearningSession $record, User $user): array
    {
        if ($record->activity_type === 'quiz') return [...$this->summary($record),
            'question' => config('learning.practice_quiz.question'), 'options' => config('learning.practice_quiz.options'),
            'answer' => $record->result['answer'] ?? $record->progress['answer'] ?? null, 'result' => $record->result,
        ];
        $ids = $this->availableIds($record, $user);
        if (! $record->completed_at && ! array_diff($ids, $record->progress['reviewed_ids'] ?? [])) {
            // Retire a set whose remaining cards were removed, without awarding learning activity.
            $record->update(['completed_at' => CarbonImmutable::now('UTC')]);
        }
        $current = $record->progress['current_id'] ?? null;
        // Deleted cards remain accounted for in the snapshot but never block the remaining cards.
        if (! in_array($current, $ids, true) && $ids && ! $record->completed_at) {
            $progress = $record->progress;
            $progress['current_id'] = array_values(array_diff($ids, $progress['reviewed_ids']))[0] ?? $ids[0];
            $progress['revealed_id'] = null;
            $record->update(['progress' => $progress]);
            $current = $progress['current_id'];
        }
        $card = $current ? $user->flashcards()->where('client_id', $current)->first() : null;

        return [...$this->summary($record), 'card' => $card?->apiData(), 'revealed' => ($record->progress['revealed_id'] ?? null) === $current,
            'position' => $current ? array_search($current, $ids, true) + 1 : 0, 'available' => count($ids),
        ];
    }
}
