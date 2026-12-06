<?php

namespace App\Http\Controllers;

use App\Models\LearningSession;
use App\Services\LearningActivityRecorder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class GeneratedQuizSessionController extends Controller
{
    public function index(Request $request)
    {
        $request->validate(['page' => ['sometimes', 'integer', 'min:1']]);
        $sessions = $request->user()->learningSessions()->where('activity_type', 'generated_quiz')->latest()->paginate(10);
        return response()->json(['data' => $sessions->getCollection()->map(fn ($session) => ['id' => $session->id, 'title' => $session->title, 'completed_at' => $session->completed_at?->toISOString(), 'score' => $session->result['score'] ?? null, 'total' => $session->result['total'] ?? null]), 'meta' => ['current_page' => $sessions->currentPage(), 'last_page' => $sessions->lastPage()]]);
    }

    private function owned(Request $request, string $id): LearningSession
    {
        return $request->user()->learningSessions()->where('activity_type', 'generated_quiz')->findOrFail($id);
    }

    private function data(Request $request, LearningSession $session): array
    {
        $quiz = $request->user()->generatedQuizzes()->findOrFail($session->source_id);
        $questions = $quiz->questions;
        if (! $session->completed_at) $questions = array_map(fn ($question) => array_intersect_key($question, array_flip(['type', 'prompt', 'options'])), $questions);
        return ['id' => $session->id, 'title' => $quiz->title, 'questions' => $questions, 'answers' => (object) ($session->progress['answers'] ?? []), 'position' => $session->progress['position'] ?? 0, 'completed_at' => $session->completed_at?->toISOString(), 'result' => $session->result];
    }

    private function normalize(string $value): string
    {
        return mb_strtolower(trim(preg_replace('/[^\pL\pN\s]/u', '', preg_replace('/\s+/u', ' ', $value))));
    }

    public function show(Request $request, string $session)
    {
        return response()->json(['data' => $this->data($request, $this->owned($request, $session))]);
    }

    public function update(Request $request, string $session)
    {
        $data = $request->validate(['position' => ['required', 'integer', 'min:0'], 'next_position' => ['sometimes', 'integer', 'min:0'], 'answer' => ['sometimes', 'string', 'max:4000'], 'user_id' => ['missing'], 'result' => ['missing'], 'completed_at' => ['missing']]);
        return DB::transaction(function () use ($request, $session, $data) {
            $request->user()->newQuery()->whereKey($request->user()->id)->lockForUpdate()->firstOrFail();
            $record = $this->owned($request, $session);
            $quiz = $request->user()->generatedQuizzes()->findOrFail($record->source_id);
            if ($data['position'] >= count($quiz->questions)) throw ValidationException::withMessages(['position' => 'Invalid question position.']);
            if (isset($data['next_position']) && ($data['next_position'] < $data['position'] || $data['next_position'] >= count($quiz->questions))) throw ValidationException::withMessages(['next_position' => 'Invalid next question position.']);
            if (! $record->completed_at) {
                $progress = $record->progress;
                $progress['position'] = $data['next_position'] ?? $data['position'];
                if (array_key_exists('answer', $data)) $progress['answers'][(string) $data['position']] = $data['answer'];
                $record->update(['progress' => $progress]);
            }
            $feedback = null;
            if (array_key_exists('answer', $data) && ! empty($quiz->questions[$data['position']]['options'])) {
                $feedback = ['correct' => in_array($this->normalize((string) $data['answer']), array_map(fn (string $answer) => $this->normalize($answer), $quiz->questions[$data['position']]['answers']), true)];
            }
            return response()->json(['data' => array_merge($this->data($request, $record), ['feedback' => $feedback])]);
        });
    }

    public function complete(Request $request, string $session, LearningActivityRecorder $recorder)
    {
        $request->validate(['answers' => ['missing'], 'score' => ['missing'], 'user_id' => ['missing']]);
        return DB::transaction(function () use ($request, $session, $recorder) {
            $user = $request->user();
            $user->newQuery()->whereKey($user->id)->lockForUpdate()->firstOrFail();
            $record = $this->owned($request, $session);
            if (! $record->completed_at) {
                $questions = $user->generatedQuizzes()->findOrFail($record->source_id)->questions;
                $answers = $record->progress['answers'] ?? [];
                $results = []; $score = 0;
                foreach ($questions as $index => $question) {
                    $answer = isset($answers[$index]) ? (string) $answers[$index] : '';
                    $expected = array_map(fn (string $value) => $this->normalize($value), $question['answers']);
                    if ($question['type'] === 'enumeration') {
                        $actual = array_values(array_unique(array_map(fn (string $value) => $this->normalize($value), preg_split('/[,;\r\n]+/u', $answer))));
                        $correct = ! array_diff($expected, $actual) && ! array_diff($actual, $expected);
                    } else $correct = $answer !== '' && in_array($this->normalize($answer), $expected, true);
                    $score += (int) $correct;
                    $results[] = ['correct' => $correct, 'answer' => $answer, 'expected' => $question['answers'], 'explanation' => $question['explanation']];
                }
                $record->update(['completed_at' => now(), 'result' => ['score' => $score, 'total' => count($questions), 'questions' => $results]]);
                $recorder->completedSession($user, $record);
            }
            return response()->json(['data' => $this->data($request, $record)]);
        });
    }
}
