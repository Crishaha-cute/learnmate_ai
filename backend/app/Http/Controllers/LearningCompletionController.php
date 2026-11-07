<?php

namespace App\Http\Controllers;

use App\Models\LearningSession;
use App\Services\LearningActivityRecorder;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class LearningCompletionController extends Controller
{
    public function index(Request $request)
    {
        $records = $request->user()->learningSessions()->whereIn('activity_type', ['flashcard_review', 'study_session'])
            ->whereNotNull('completed_at')->orderByDesc('completed_at')->limit(2000)->get();

        return response()->json(['data' => $records->map(fn (LearningSession $record) => [
            'id' => $record->id, 'title' => $record->title,
            'sourceId' => ($record->source_type === 'flashcard' ? 'card:' : 'material:').$record->source_id,
            'completedAt' => $record->completed_at->toISOString(),
        ])]);
    }

    private function protectedFields(): array
    {
        return array_fill_keys(['user_id', 'count', 'total_activities', 'occurred_at', 'completed_at', 'activity_type', 'xp'], ['missing']);
    }

    private function begin(Request $request, LearningActivityRecorder $recorder, string $type, string $sourceType, string $sourceId, string $title): LearningSession
    {
        return $request->user()->learningSessions()->firstOrCreate([
            'activity_type' => $type, 'source_type' => $sourceType, 'source_id' => $sourceId,
            'activity_date' => $recorder->date($request->user()),
        ], ['title' => mb_substr($title, 0, 200), 'started_at' => CarbonImmutable::now('UTC')]);
    }

    public function start(Request $request, LearningActivityRecorder $recorder)
    {
        $data = $request->validate([...$this->protectedFields(), 'source_type' => ['required', Rule::in(['flashcard', 'study_material'])], 'source_id' => ['required', 'string', 'max:64']]);
        $source = $data['source_type'] === 'flashcard'
            ? $request->user()->flashcards()->where('client_id', $data['source_id'])->firstOrFail()
            : $request->user()->studyMaterials()->findOrFail($data['source_id']);
        $type = $data['source_type'] === 'flashcard' ? 'flashcard_review' : 'study_session';
        $session = $this->begin($request, $recorder, $type, $data['source_type'], $data['source_id'], $source->front ?? $source->title);

        return response()->json(['data' => $this->sessionData($session)]);
    }

    public function reveal(Request $request, string $session)
    {
        $request->validate($this->protectedFields());
        $record = $request->user()->learningSessions()->where('activity_type', 'flashcard_review')->findOrFail($session);
        // A separate reveal step is required before a review can be completed.
        $record->update(['revealed_at' => $record->revealed_at ?? CarbonImmutable::now('UTC')]);

        return response()->json(['data' => $this->sessionData($record)]);
    }

    public function complete(Request $request, string $session, LearningActivityRecorder $recorder)
    {
        $request->validate($this->protectedFields());

        return DB::transaction(function () use ($request, $session, $recorder) {
            $request->user()->newQuery()->whereKey($request->user()->id)->lockForUpdate()->firstOrFail();
            $record = $request->user()->learningSessions()->whereIn('activity_type', ['flashcard_review', 'study_session'])->lockForUpdate()->findOrFail($session);
            if (! $record->completed_at) {
                $this->validateCurrentSession($request, $record, $recorder);
                if ($record->activity_type === 'flashcard_review') {
                    $request->user()->flashcards()->where('client_id', $record->source_id)->firstOrFail();
                    if (! $record->revealed_at) {
                        throw ValidationException::withMessages(['session' => 'Reveal the answer before completing this review.']);
                    }
                } else {
                    $request->user()->studyMaterials()->findOrFail($record->source_id);
                    if ($record->started_at->addSeconds(config('learning.study_session_seconds'))->isFuture()) {
                        throw ValidationException::withMessages(['session' => 'Study for at least '.config('learning.study_session_seconds').' seconds before completing this review.']);
                    }
                }
                $record->update(['completed_at' => CarbonImmutable::now('UTC')]);
                $recorder->completedSession($request->user(), $record);
            }

            return response()->json(['data' => $this->sessionData($record)]);
        });
    }

    public function quizStart(Request $request, LearningActivityRecorder $recorder)
    {
        $request->validate($this->protectedFields());
        $quiz = config('learning.practice_quiz');
        $session = DB::transaction(function () use ($request, $recorder, $quiz) {
            $request->user()->newQuery()->whereKey($request->user()->id)->lockForUpdate()->firstOrFail();
            $dayStart = CarbonImmutable::now($recorder->timezone($request->user()))->startOfDay();
            return $request->user()->learningSessions()->where('activity_type', 'quiz')->where('source_id', $quiz['id'])
                ->whereNull('completed_at')->orderByDesc('updated_at')->first()
                ?? $request->user()->learningSessions()->where('activity_type', 'quiz')->where('source_id', $quiz['id'])
                    ->where('completed_at', '>=', $dayStart->utc())->where('completed_at', '<', $dayStart->addDay()->utc())->first()
                ?? $this->begin($request, $recorder, 'quiz', 'practice_quiz', $quiz['id'], $quiz['title']);
        });

        return response()->json(['data' => [...$this->sessionData($session), 'question' => $quiz['question'], 'options' => $quiz['options']]]);
    }

    public function quizComplete(Request $request, string $session, LearningActivityRecorder $recorder)
    {
        $quiz = config('learning.practice_quiz');
        $data = $request->validate([...$this->protectedFields(), 'answer' => ['required', 'integer', 'between:0,'.(count($quiz['options']) - 1)]]);

        return DB::transaction(function () use ($request, $session, $recorder, $quiz, $data) {
            $request->user()->newQuery()->whereKey($request->user()->id)->lockForUpdate()->firstOrFail();
            $record = $request->user()->learningSessions()->where('activity_type', 'quiz')->where('source_id', $quiz['id'])->lockForUpdate()->findOrFail($session);
            if (! $record->completed_at) {
                // A saved quiz can span study days; activity belongs to its actual completion time.
                $record->update(['completed_at' => CarbonImmutable::now('UTC'), 'result' => [
                    'answer' => $data['answer'], 'correct' => $data['answer'] === $quiz['answer'],
                    'score' => $data['answer'] === $quiz['answer'] ? 1 : 0, 'total' => 1,
                    'explanation' => $quiz['explanation'],
                ]]);
                $recorder->completedSession($request->user(), $record);
            }

            return response()->json(['data' => $this->sessionData($record)]);
        });
    }

    public function quizCheck(Request $request)
    {
        // Repeating the fixed question remains available without farming calendar activity.
        $quiz = config('learning.practice_quiz');
        $data = $request->validate(['answer' => ['required', 'integer', 'between:0,'.(count($quiz['options']) - 1)]]);

        return response()->json(['data' => ['answer' => $data['answer'], 'correct' => $data['answer'] === $quiz['answer'], 'score' => $data['answer'] === $quiz['answer'] ? 1 : 0, 'total' => 1, 'explanation' => $quiz['explanation']]]);
    }

    private function validateCurrentSession(Request $request, LearningSession $session, LearningActivityRecorder $recorder): void
    {
        if ($session->activity_date !== $recorder->date($request->user())) {
            throw ValidationException::withMessages(['session' => 'This study day has ended. Start a new session.']);
        }
    }

    private function sessionData(LearningSession $session): array
    {
        return [
            'id' => $session->id, 'activity_type' => $session->activity_type, 'title' => $session->title,
            'started_at' => $session->started_at->toISOString(), 'revealed_at' => $session->revealed_at?->toISOString(),
            'completed_at' => $session->completed_at?->toISOString(), 'result' => $session->result,
            'minimum_seconds' => $session->activity_type === 'study_session' ? config('learning.study_session_seconds') : 0,
        ];
    }
}
