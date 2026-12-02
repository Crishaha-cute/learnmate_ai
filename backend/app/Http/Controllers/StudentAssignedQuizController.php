<?php

namespace App\Http\Controllers;

use App\Models\Assignment;
use App\Models\ClassroomEnrollment;
use App\Models\LearningSession;
use App\Services\LearningActivityRecorder;
use App\Services\NotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class StudentAssignedQuizController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $studentId = $request->user()->id;

        $classroomIds = ClassroomEnrollment::query()
            ->where('student_id', $studentId)
            ->where('status', 'active')
            ->whereHas('classroom', fn ($q) => $q->whereNull('archived_at'))
            ->pluck('classroom_id');

        if ($classroomIds->isEmpty()) {
            return response()->json(['quizzes' => []]);
        }

        $assignments = Assignment::query()
            ->whereIn('classroom_id', $classroomIds)
            ->whereNotNull('generated_quiz_id')
            ->whereNotNull('published_at')
            ->whereIn('status', ['active', 'closed'])
            ->with([
                'classroom:id,name,subject,section',
                'teacher:id,name,display_name',
                'classroomMaterial:id,title,file_type',
            ])
            ->latest('published_at')
            ->get();

        $sessions = LearningSession::query()
            ->where('user_id', $studentId)
            ->whereIn('assignment_id', $assignments->pluck('id'))
            ->latest('created_at')
            ->get()
            ->groupBy('assignment_id');

        $quizzes = $assignments->map(function (Assignment $a) use ($sessions) {
            return $this->serializeForStudent($a, $sessions->get($a->id, collect()));
        });

        return response()->json([
            'quizzes' => $quizzes->values(),
        ]);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $assignment = $this->findAuthorizedAssignment($request, $id);
        $sessions = LearningSession::query()
            ->where('user_id', $request->user()->id)
            ->where('assignment_id', $assignment->id)
            ->latest('created_at')
            ->get();

        return response()->json([
            'quiz' => $this->serializeForStudent($assignment, $sessions),
            'attempts' => $sessions->map(function (LearningSession $s) {
                $total = (int) ($s->result['total'] ?? 0);
                $score = (int) ($s->result['score'] ?? 0);

                return [
                    'session_id' => $s->id,
                    'completed' => $s->completed_at !== null,
                    'score' => $s->completed_at ? $score : null,
                    'total' => $s->completed_at ? $total : null,
                    'percentage' => $s->completed_at && $total > 0 ? round(($score / $total) * 100, 1) : null,
                    'started_at' => $s->started_at?->toISOString(),
                    'completed_at' => $s->completed_at?->toISOString(),
                ];
            })->values(),
        ]);
    }

    public function start(Request $request, int $id, LearningActivityRecorder $recorder): JsonResponse
    {
        $assignment = $this->findAuthorizedAssignment($request, $id);
        $student = $request->user();
        $now = Carbon::now();

        if ($assignment->status !== 'active' || $assignment->closed_at !== null) {
            throw ValidationException::withMessages(['quiz' => ['This quiz is closed and no longer accepts attempts.']]);
        }
        if ($assignment->starts_at && $assignment->starts_at->gt($now)) {
            throw ValidationException::withMessages(['quiz' => ['This quiz has not opened yet.']]);
        }
        if ($assignment->due_at && $assignment->due_at->lt($now)) {
            throw ValidationException::withMessages(['quiz' => ['This quiz deadline has passed.']]);
        }

        return DB::transaction(function () use ($student, $assignment, $recorder) {
            $student->newQuery()->whereKey($student->id)->lockForUpdate()->firstOrFail();

            $existingInProgress = LearningSession::query()
                ->where('user_id', $student->id)
                ->where('assignment_id', $assignment->id)
                ->whereNull('completed_at')
                ->latest('created_at')
                ->first();

            if ($existingInProgress) {
                return response()->json([
                    'session' => $this->serializeSession($assignment, $existingInProgress),
                ]);
            }

            $completedCount = LearningSession::query()
                ->where('user_id', $student->id)
                ->where('assignment_id', $assignment->id)
                ->whereNotNull('completed_at')
                ->count();

            if ($completedCount >= $assignment->allowed_attempts) {
                throw ValidationException::withMessages([
                    'quiz' => ['You have reached the maximum number of allowed attempts for this quiz.'],
                ]);
            }

            $quiz = $assignment->quiz;
            if (! $quiz) {
                abort(404, 'Quiz questions not found.');
            }

            $indices = range(0, max(0, count($quiz->questions) - 1));
            if ($assignment->shuffle_questions) {
                shuffle($indices);
            }

            $choiceOrders = [];
            foreach ($quiz->questions as $idx => $q) {
                $opts = $q['options'] ?? [];
                if ($assignment->shuffle_choices && ($q['type'] ?? '') !== 'true_false' && count($opts) > 1) {
                    $shuffled = $opts;
                    shuffle($shuffled);
                    $choiceOrders[(string) $idx] = $shuffled;
                } else {
                    $choiceOrders[(string) $idx] = $opts;
                }
            }

            $session = $student->learningSessions()->create([
                'activity_type' => 'generated_quiz',
                'source_type' => 'assigned_quiz_'.($completedCount + 1),
                'source_id' => $quiz->id,
                'assignment_id' => $assignment->id,
                'activity_date' => $recorder->date($student),
                'title' => $assignment->title,
                'started_at' => now(),
                'progress' => [
                    'position' => 0,
                    'answers' => [],
                    'question_order' => $indices,
                    'choice_orders' => $choiceOrders,
                ],
            ]);

            return response()->json([
                'session' => $this->serializeSession($assignment, $session),
            ], 201);
        });
    }

    public function session(Request $request, string $sessionId): JsonResponse
    {
        $session = LearningSession::query()
            ->where('user_id', $request->user()->id)
            ->where('activity_type', 'generated_quiz')
            ->whereNotNull('assignment_id')
            ->findOrFail($sessionId);

        $assignment = $this->findAuthorizedAssignment($request, (int) $session->assignment_id);

        return response()->json([
            'session' => $this->serializeSession($assignment, $session),
        ]);
    }

    public function submit(Request $request, int $id, LearningActivityRecorder $recorder, NotificationService $notifications): JsonResponse
    {
        $data = $request->validate([
            'session_id' => ['required', 'string'],
            'answers' => ['present', 'array'],
        ]);

        $assignment = $this->findAuthorizedAssignment($request, $id);
        $student = $request->user();

        return DB::transaction(function () use ($student, $assignment, $data, $recorder, $notifications) {
            $student->newQuery()->whereKey($student->id)->lockForUpdate()->firstOrFail();

            $session = LearningSession::query()
                ->where('user_id', $student->id)
                ->where('assignment_id', $assignment->id)
                ->findOrFail($data['session_id']);

            if ($session->completed_at !== null) {
                return response()->json([
                    'message' => 'Quiz already submitted.',
                    'session' => $this->serializeSession($assignment, $session),
                ]);
            }

            // Allow students who started before the deadline a 60s submission grace window.
            if ($assignment->due_at && $session->started_at && $session->started_at->gt($assignment->due_at)) {
                throw ValidationException::withMessages(['quiz' => ['This attempt was started after the deadline.']]);
            }

            $quiz = $assignment->quiz;
            $questions = $quiz?->questions ?? [];
            $submittedAnswers = $data['answers'] ?? [];

            $results = [];
            $score = 0;

            foreach ($questions as $index => $question) {
                $raw = $submittedAnswers[(string) $index] ?? $submittedAnswers[$index] ?? null;
                $expected = array_map(fn (string $v) => $this->normalize($v), $question['answers'] ?? []);

                if (($question['type'] ?? '') === 'multiple_answer') {
                    $selectedList = is_array($raw) ? $raw : (is_string($raw) && $raw !== '' ? [$raw] : []);
                    $actualNorm = array_values(array_unique(array_map(fn ($v) => $this->normalize((string) $v), $selectedList)));
                    $correct = $actualNorm !== [] && ! array_diff($expected, $actualNorm) && ! array_diff($actualNorm, $expected);
                    $answerText = implode(', ', array_map(fn ($v) => (string) $v, $selectedList));
                } else {
                    $answerText = is_string($raw) ? $raw : '';
                    $correct = $answerText !== '' && in_array($this->normalize($answerText), $expected, true);
                }

                $score += (int) $correct;
                $results[] = [
                    'correct' => $correct,
                    'answer' => $answerText,
                    'expected' => $question['answers'] ?? [],
                    'explanation' => $question['explanation'] ?? '',
                ];
            }

            $progress = $session->progress ?? [];
            $progress['answers'] = $submittedAnswers;

            $session->update([
                'progress' => $progress,
                'completed_at' => now(),
                'result' => [
                    'score' => $score,
                    'total' => count($questions),
                    'questions' => $results,
                ],
            ]);

            $recorder->completedSession($student, $session);

            DB::afterCommit(function () use ($notifications, $assignment, $student, $session, $score, $questions) {
                $notifications->notifyQuizCompleted($assignment, $student, $session, $score, count($questions));
            });

            return response()->json([
                'message' => 'Quiz submitted successfully.',
                'session' => $this->serializeSession($assignment, $session),
            ]);
        });
    }

    private function findAuthorizedAssignment(Request $request, int $id): Assignment
    {
        $assignment = Assignment::query()
            ->whereNotNull('generated_quiz_id')
            ->whereNotNull('published_at')
            ->whereIn('status', ['active', 'closed'])
            ->with([
                'classroom:id,name,subject,section,archived_at',
                'teacher:id,name,display_name',
                'classroomMaterial:id,title,file_type',
                'quiz',
            ])
            ->findOrFail($id);

        if (! $assignment->classroom || $assignment->classroom->archived_at !== null) {
            abort(403, 'Forbidden.');
        }

        $enrolled = ClassroomEnrollment::query()
            ->where('classroom_id', $assignment->classroom_id)
            ->where('student_id', $request->user()->id)
            ->where('status', 'active')
            ->exists();

        if (! $enrolled) {
            abort(403, 'Forbidden.');
        }

        return $assignment;
    }

    private function serializeForStudent(Assignment $a, $sessions): array
    {
        $now = Carbon::now();
        $completedSessions = $sessions->filter(fn (LearningSession $s) => $s->completed_at !== null);
        $inProgressSession = $sessions->first(fn (LearningSession $s) => $s->completed_at === null);
        $completedCount = $completedSessions->count();
        $latestCompleted = $completedSessions->first();

        if ($a->starts_at && $a->starts_at->gt($now)) {
            $studentStatus = 'upcoming';
        } elseif ($inProgressSession) {
            $studentStatus = 'in_progress';
        } elseif ($completedCount > 0 && ($completedCount >= $a->allowed_attempts || $a->status === 'closed' || ($a->due_at && $a->due_at->lt($now)))) {
            $studentStatus = 'completed';
        } elseif ($a->status === 'closed' || $a->closed_at !== null || ($a->due_at && $a->due_at->lt($now))) {
            $studentStatus = 'overdue';
        } elseif ($completedCount > 0) {
            $studentStatus = 'completed';
        } else {
            $studentStatus = 'available';
        }

        $bestPct = $completedSessions->map(function (LearningSession $s) {
            $total = (int) ($s->result['total'] ?? 0);
            if ($total <= 0) {
                return null;
            }

            return round((((int) ($s->result['score'] ?? 0)) / $total) * 100, 1);
        })->filter(fn ($v) => $v !== null)->max();

        return [
            'id' => $a->id,
            'title' => $a->title,
            'instructions' => $a->instructions,
            'classroom_id' => $a->classroom_id,
            'classroom_name' => $a->classroom?->name ?? 'Classroom',
            'teacher_name' => $a->teacher?->display_name ?: $a->teacher?->name ?? 'Teacher',
            'material_title' => $a->classroomMaterial?->title ?? 'Learning Material',
            'question_count' => (int) $a->question_count,
            'difficulty' => $a->difficulty,
            'question_types' => $a->question_types ?? [],
            'time_limit_minutes' => $a->time_limit_minutes,
            'allowed_attempts' => (int) $a->allowed_attempts,
            'attempts_used' => $completedCount,
            'in_progress_session_id' => $inProgressSession?->id,
            'latest_session_id' => $latestCompleted?->id,
            'best_percentage' => $bestPct,
            'starts_at' => $a->starts_at?->toISOString(),
            'due_at' => $a->due_at?->toISOString(),
            'student_status' => $studentStatus,
        ];
    }

    private function serializeSession(Assignment $assignment, LearningSession $session): array
    {
        $quiz = $assignment->quiz;
        $rawQuestions = $quiz?->questions ?? [];
        $progress = $session->progress ?? [];
        $order = $progress['question_order'] ?? range(0, max(0, count($rawQuestions) - 1));
        $choiceOrders = $progress['choice_orders'] ?? [];

        $questions = [];
        foreach ($order as $origIdx) {
            if (! isset($rawQuestions[$origIdx])) {
                continue;
            }
            $q = $rawQuestions[$origIdx];
            $questions[] = [
                'index' => $origIdx,
                'type' => $q['type'],
                'prompt' => $q['prompt'],
                'options' => $choiceOrders[(string) $origIdx] ?? ($q['options'] ?? []),
            ];
        }

        $remainingSeconds = null;
        if ($assignment->time_limit_minutes && $session->started_at && ! $session->completed_at) {
            $deadline = $session->started_at->copy()->addMinutes($assignment->time_limit_minutes);
            if ($assignment->due_at && $assignment->due_at->lt($deadline)) {
                $deadline = $assignment->due_at;
            }
            $remainingSeconds = max(0, Carbon::now()->diffInSeconds($deadline, false));
        }

        return [
            'id' => $session->id,
            'assignment_id' => $assignment->id,
            'title' => $assignment->title,
            'instructions' => $assignment->instructions,
            'classroom_name' => $assignment->classroom?->name ?? 'Classroom',
            'material_title' => $assignment->classroomMaterial?->title ?? 'Learning Material',
            'time_limit_minutes' => $assignment->time_limit_minutes,
            'remaining_seconds' => $remainingSeconds,
            'due_at' => $assignment->due_at?->toISOString(),
            'questions' => $questions,
            'answers' => (object) ($progress['answers'] ?? []),
            'completed_at' => $session->completed_at?->toISOString(),
            'result' => $session->completed_at ? $session->result : null,
        ];
    }

    private function normalize(string $value): string
    {
        return mb_strtolower(trim(preg_replace('/[^\pL\pN\s]/u', '', preg_replace('/\s+/u', ' ', $value))));
    }
}
