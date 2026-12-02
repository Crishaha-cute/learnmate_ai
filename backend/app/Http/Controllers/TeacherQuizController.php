<?php

namespace App\Http\Controllers;

use App\Models\Assignment;
use App\Models\Classroom;
use App\Models\ClassroomEnrollment;
use App\Models\ClassroomMaterial;
use App\Models\GeneratedQuiz;
use App\Models\LearningSession;
use App\Services\NotificationService;
use App\Services\TeacherQuizGenerator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

class TeacherQuizController extends Controller
{
    private const QUESTION_TYPES = ['multiple_choice', 'multiple_answer', 'true_false'];
    private const DIFFICULTIES = ['easy', 'medium', 'hard', 'mixed'];

    public function generate(Request $request, TeacherQuizGenerator $generator): JsonResponse
    {
        $data = $request->validate([
            'classroom_id' => ['required', 'integer'],
            'classroom_material_id' => ['required', 'integer'],
            'question_types' => ['required', 'array', 'min:1', 'max:3'],
            'question_types.*' => ['required', 'distinct', Rule::in(self::QUESTION_TYPES)],
            'question_count' => ['required', 'integer', 'between:1,30'],
            'difficulty' => ['required', Rule::in(self::DIFFICULTIES)],
        ]);

        if ($data['question_count'] < count($data['question_types'])) {
            throw ValidationException::withMessages([
                'question_count' => ['Question count must be at least the number of selected question types.'],
            ]);
        }

        $classroom = Classroom::query()
            ->where('teacher_id', $request->user()->id)
            ->findOrFail($data['classroom_id']);

        $material = ClassroomMaterial::query()
            ->where('classroom_id', $classroom->id)
            ->findOrFail($data['classroom_material_id']);

        $questions = $generator->generateFromMaterial(
            $material,
            $data['question_types'],
            $data['difficulty'],
            (int) $data['question_count']
        );

        return response()->json([
            'questions' => $questions,
        ]);
    }

    public function index(Request $request): JsonResponse
    {
        $teacherId = $request->user()->id;
        $classroomId = $request->query('classroom_id');
        $status = $request->query('status', 'all');

        $query = Assignment::query()
            ->where('teacher_id', $teacherId)
            ->whereNotNull('generated_quiz_id')
            ->with([
                'classroom' => fn ($q) => $q->select('id', 'name', 'subject', 'section')->withCount(['enrollments as students_count' => fn ($eq) => $eq->where('status', 'active')]),
                'classroomMaterial:id,title,file_type',
            ])
            ->withCount([
                'attempts as attempts_count',
                'attempts as completed_count' => fn ($q) => $q->whereNotNull('completed_at'),
            ]);

        if ($classroomId !== null && $classroomId !== '') {
            $query->where('classroom_id', (int) $classroomId);
        }

        if (in_array($status, ['draft', 'active', 'closed'], true)) {
            $query->where('status', $status);
        }

        $quizzes = $query->latest('created_at')->get()->map(function (Assignment $a) {
            return $this->serializeSummary($a);
        });

        return response()->json([
            'quizzes' => $quizzes->values(),
        ]);
    }

    public function store(Request $request, TeacherQuizGenerator $generator, NotificationService $notifications): JsonResponse
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:200'],
            'classroom_id' => ['required', 'integer'],
            'classroom_material_id' => ['required', 'integer'],
            'instructions' => ['nullable', 'string', 'max:2000'],
            'question_types' => ['required', 'array', 'min:1', 'max:3'],
            'question_types.*' => ['required', 'distinct', Rule::in(self::QUESTION_TYPES)],
            'question_count' => ['required', 'integer', 'between:1,30'],
            'difficulty' => ['required', Rule::in(self::DIFFICULTIES)],
            'time_limit_minutes' => ['nullable', 'integer', 'between:1,240'],
            'allowed_attempts' => ['required', 'integer', 'between:1,20'],
            'starts_at' => ['nullable', 'date'],
            'due_at' => ['required', 'date'],
            'shuffle_questions' => ['sometimes', 'boolean'],
            'shuffle_choices' => ['sometimes', 'boolean'],
            'publish' => ['sometimes', 'boolean'],
            'questions' => ['required', 'array', 'min:1', 'max:30'],
        ]);

        if ($data['question_count'] < count($data['question_types'])) {
            throw ValidationException::withMessages([
                'question_count' => ['Question count must be at least the number of selected question types.'],
            ]);
        }

        if (! empty($data['starts_at']) && strtotime($data['due_at']) <= strtotime($data['starts_at'])) {
            throw ValidationException::withMessages([
                'due_at' => ['Deadline must be later than the start date and time.'],
            ]);
        }

        $classroom = Classroom::query()
            ->where('teacher_id', $request->user()->id)
            ->findOrFail($data['classroom_id']);

        $material = ClassroomMaterial::query()
            ->where('classroom_id', $classroom->id)
            ->findOrFail($data['classroom_material_id']);

        $generator->validateQuestions(
            $data['questions'],
            $data['question_types'],
            (int) $data['question_count']
        );

        $publish = (bool) ($data['publish'] ?? true);

        $assignment = DB::transaction(function () use ($request, $classroom, $material, $data, $publish) {
            $quiz = $request->user()->generatedQuizzes()->create([
                'classroom_id' => $classroom->id,
                'classroom_material_id' => $material->id,
                'title' => trim($data['title']),
                'difficulty' => $data['difficulty'],
                'formats' => $data['question_types'],
                'questions' => array_values($data['questions']),
            ]);

            return Assignment::create([
                'classroom_id' => $classroom->id,
                'teacher_id' => $request->user()->id,
                'classroom_material_id' => $material->id,
                'generated_quiz_id' => $quiz->id,
                'title' => trim($data['title']),
                'instructions' => isset($data['instructions']) && trim($data['instructions']) !== '' ? trim($data['instructions']) : null,
                'type' => 'assessment',
                'status' => $publish ? 'active' : 'draft',
                'difficulty' => $data['difficulty'],
                'question_types' => $data['question_types'],
                'question_count' => (int) $data['question_count'],
                'time_limit_minutes' => $data['time_limit_minutes'] ?? null,
                'allowed_attempts' => (int) $data['allowed_attempts'],
                'shuffle_questions' => (bool) ($data['shuffle_questions'] ?? false),
                'shuffle_choices' => (bool) ($data['shuffle_choices'] ?? false),
                'starts_at' => $data['starts_at'] ?? null,
                'due_at' => $data['due_at'],
                'published_at' => $publish ? now() : null,
            ]);
        });

        $assignment->load([
            'classroom' => fn ($q) => $q->select('id', 'name', 'subject', 'section')->withCount(['enrollments as students_count' => fn ($eq) => $eq->where('status', 'active')]),
            'classroomMaterial:id,title,file_type',
        ]);

        if ($publish) {
            $notifications->notifyClassroomQuizPublished($classroom, $assignment);
        }

        return response()->json([
            'message' => $publish ? 'Quiz published to classroom.' : 'Quiz saved as draft.',
            'quiz' => $this->serializeSummary($assignment),
        ], 201);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $assignment = $this->findOwnedQuizAssignment($request, $id);
        $assignment->load([
            'classroom:id,name,subject,section',
            'classroomMaterial:id,title,file_type',
            'quiz',
        ]);

        $enrolledStudents = ClassroomEnrollment::query()
            ->where('classroom_id', $assignment->classroom_id)
            ->where('status', 'active')
            ->with('student:id,name,email')
            ->get()
            ->pluck('student')
            ->filter()
            ->values();

        $attempts = LearningSession::query()
            ->where('assignment_id', $assignment->id)
            ->with('user:id,name,email')
            ->latest('created_at')
            ->get();

        $completedAttempts = $attempts->filter(fn (LearningSession $s) => $s->completed_at !== null);
        $scores = $completedAttempts->map(function (LearningSession $s) {
            $total = (int) ($s->result['total'] ?? 0);
            if ($total <= 0) {
                return null;
            }

            return round((((int) ($s->result['score'] ?? 0)) / $total) * 100, 1);
        })->filter(fn ($v) => $v !== null);

        $completedStudentIds = $completedAttempts->pluck('user_id')->unique()->count();
        $totalAssigned = $enrolledStudents->count();

        $questions = $assignment->quiz?->questions ?? [];
        $questionAccuracy = [];
        $totalCorrect = 0;
        $totalIncorrect = 0;

        foreach ($questions as $idx => $q) {
            $correctCount = 0;
            $incorrectCount = 0;
            foreach ($completedAttempts as $ca) {
                $rq = $ca->result['questions'][$idx] ?? null;
                if (! is_array($rq) || trim((string) ($rq['answer'] ?? '')) === '') {
                    continue;
                }
                if (! empty($rq['correct'])) {
                    $correctCount++;
                    $totalCorrect++;
                } else {
                    $incorrectCount++;
                    $totalIncorrect++;
                }
            }
            $attemptCount = $correctCount + $incorrectCount;
            $questionAccuracy[] = [
                'index' => $idx + 1,
                'label' => 'Q'.($idx + 1),
                'prompt' => $q['prompt'] ?? 'Question '.($idx + 1),
                'type' => $q['type'] ?? 'multiple_choice',
                'correct_count' => $correctCount,
                'incorrect_count' => $incorrectCount,
                'attempt_count' => $attemptCount,
                'accuracy_rate' => $attemptCount > 0 ? round(($correctCount / $attemptCount) * 100, 1) : null,
            ];
        }

        $mostMissed = collect($questionAccuracy)
            ->filter(fn (array $q) => $q['incorrect_count'] > 0)
            ->sortByDesc('incorrect_count')
            ->take(5)
            ->values()
            ->all();

        $buckets = [
            ['label' => '0–49%', 'count' => 0],
            ['label' => '50–69%', 'count' => 0],
            ['label' => '70–84%', 'count' => 0],
            ['label' => '85–100%', 'count' => 0],
        ];
        foreach ($scores as $pct) {
            if ($pct < 50) {
                $buckets[0]['count']++;
            } elseif ($pct < 70) {
                $buckets[1]['count']++;
            } elseif ($pct < 85) {
                $buckets[2]['count']++;
            } else {
                $buckets[3]['count']++;
            }
        }

        $submissionTrend = $attempts
            ->groupBy(fn (LearningSession $s) => ($s->completed_at ?? $s->started_at ?? $s->created_at)?->toDateString() ?? '')
            ->filter(fn ($group, $date) => $date !== '')
            ->sortKeys()
            ->map(fn ($group, string $date) => [
                'date' => $date,
                'submissions' => $group->count(),
                'completed' => $group->filter(fn (LearningSession $s) => $s->completed_at !== null)->count(),
            ])
            ->values()
            ->all();

        return response()->json([
            'quiz' => [
                ...$this->serializeSummary($assignment),
                'instructions' => $assignment->instructions,
                'questions' => $questions,
            ],
            'performance' => [
                'total_assigned_students' => $totalAssigned,
                'students_completed' => $completedStudentIds,
                'students_not_attempted' => $enrolledStudents->reject(fn ($s) => $attempts->pluck('user_id')->contains($s->id))->count(),
                'total_attempts' => $attempts->count(),
                'average_score' => $scores->isNotEmpty() ? round($scores->avg(), 1) : null,
                'highest_score' => $scores->isNotEmpty() ? round((float) $scores->max(), 1) : null,
                'lowest_score' => $scores->isNotEmpty() ? round((float) $scores->min(), 1) : null,
                'completion_rate' => $totalAssigned > 0 ? round(($completedStudentIds / $totalAssigned) * 100, 1) : null,
            ],
            'analytics' => [
                'question_accuracy' => $questionAccuracy,
                'most_missed' => $mostMissed,
                'answer_breakdown' => ['correct' => $totalCorrect, 'incorrect' => $totalIncorrect],
                'score_distribution' => $buckets,
                'submission_trend' => $submissionTrend,
            ],
            'student_results' => $attempts->map(function (LearningSession $s) {
                $total = (int) ($s->result['total'] ?? 0);
                $score = (int) ($s->result['score'] ?? 0);

                return [
                    'session_id' => $s->id,
                    'student_id' => $s->user_id,
                    'student_name' => $s->user?->name ?? 'Student',
                    'student_email' => $s->user?->email ?? '',
                    'score' => $s->completed_at ? $score : null,
                    'total' => $s->completed_at ? $total : null,
                    'percentage' => $s->completed_at && $total > 0 ? round(($score / $total) * 100, 1) : null,
                    'completed' => $s->completed_at !== null,
                    'submitted_at' => ($s->completed_at ?? $s->started_at ?? $s->created_at)?->toISOString(),
                ];
            })->values(),
        ]);
    }

    public function update(Request $request, int $id, TeacherQuizGenerator $generator): JsonResponse
    {
        $assignment = $this->findOwnedQuizAssignment($request, $id);

        $data = $request->validate([
            'title' => ['required', 'string', 'max:200'],
            'instructions' => ['nullable', 'string', 'max:2000'],
            'time_limit_minutes' => ['nullable', 'integer', 'between:1,240'],
            'allowed_attempts' => ['required', 'integer', 'between:1,20'],
            'starts_at' => ['nullable', 'date'],
            'due_at' => ['required', 'date'],
            'shuffle_questions' => ['sometimes', 'boolean'],
            'shuffle_choices' => ['sometimes', 'boolean'],
            'questions' => ['sometimes', 'array', 'min:1', 'max:30'],
        ]);

        if (! empty($data['starts_at']) && strtotime($data['due_at']) <= strtotime($data['starts_at'])) {
            throw ValidationException::withMessages([
                'due_at' => ['Deadline must be later than the start date and time.'],
            ]);
        }

        if (isset($data['questions'])) {
            if ($assignment->attempts()->exists()) {
                throw ValidationException::withMessages([
                    'questions' => ['Cannot modify questions after students have already started or submitted attempts.'],
                ]);
            }
            $generator->validateQuestions(
                $data['questions'],
                $assignment->question_types ?? self::QUESTION_TYPES,
                (int) $assignment->question_count
            );
        }

        DB::transaction(function () use ($assignment, $data) {
            $assignment->update([
                'title' => trim($data['title']),
                'instructions' => isset($data['instructions']) && trim($data['instructions']) !== '' ? trim($data['instructions']) : null,
                'time_limit_minutes' => $data['time_limit_minutes'] ?? null,
                'allowed_attempts' => (int) $data['allowed_attempts'],
                'starts_at' => $data['starts_at'] ?? null,
                'due_at' => $data['due_at'],
                'shuffle_questions' => (bool) ($data['shuffle_questions'] ?? $assignment->shuffle_questions),
                'shuffle_choices' => (bool) ($data['shuffle_choices'] ?? $assignment->shuffle_choices),
            ]);

            if ($assignment->quiz) {
                $updates = ['title' => trim($data['title'])];
                if (isset($data['questions'])) {
                    $updates['questions'] = array_values($data['questions']);
                }
                $assignment->quiz->update($updates);
            }
        });

        $assignment->load([
            'classroom' => fn ($q) => $q->select('id', 'name', 'subject', 'section')->withCount(['enrollments as students_count' => fn ($eq) => $eq->where('status', 'active')]),
            'classroomMaterial:id,title,file_type',
        ]);

        return response()->json([
            'message' => 'Quiz updated successfully.',
            'quiz' => $this->serializeSummary($assignment),
        ]);
    }

    public function publish(Request $request, int $id, NotificationService $notifications): JsonResponse
    {
        $assignment = $this->findOwnedQuizAssignment($request, $id);
        $wasPublished = $assignment->published_at !== null && $assignment->status === 'active';
        $assignment->forceFill([
            'status' => 'active',
            'published_at' => $assignment->published_at ?? now(),
            'closed_at' => null,
        ])->save();

        $assignment->load([
            'classroom' => fn ($q) => $q->select('id', 'name', 'subject', 'section')->withCount(['enrollments as students_count' => fn ($eq) => $eq->where('status', 'active')]),
            'classroomMaterial:id,title,file_type',
        ]);

        if (! $wasPublished && $assignment->classroom) {
            $notifications->notifyClassroomQuizPublished($assignment->classroom, $assignment);
        }

        return response()->json([
            'message' => 'Quiz published.',
            'quiz' => $this->serializeSummary($assignment),
        ]);
    }

    public function close(Request $request, int $id): JsonResponse
    {
        $assignment = $this->findOwnedQuizAssignment($request, $id);
        $assignment->forceFill([
            'status' => 'closed',
            'closed_at' => now(),
        ])->save();

        $assignment->load([
            'classroom' => fn ($q) => $q->select('id', 'name', 'subject', 'section')->withCount(['enrollments as students_count' => fn ($eq) => $eq->where('status', 'active')]),
            'classroomMaterial:id,title,file_type',
        ]);

        return response()->json([
            'message' => 'Quiz closed.',
            'quiz' => $this->serializeSummary($assignment),
        ]);
    }

    public function destroy(Request $request, int $id): Response
    {
        $assignment = $this->findOwnedQuizAssignment($request, $id);

        DB::transaction(function () use ($assignment) {
            $assignment->delete();
        });

        return response()->noContent();
    }

    private function findOwnedQuizAssignment(Request $request, int $id): Assignment
    {
        return Assignment::query()
            ->where('teacher_id', $request->user()->id)
            ->whereNotNull('generated_quiz_id')
            ->findOrFail($id);
    }

    private function serializeSummary(Assignment $a): array
    {
        return [
            'id' => $a->id,
            'title' => $a->title,
            'classroom_id' => $a->classroom_id,
            'classroom_name' => $a->classroom?->name ?? 'Classroom',
            'classroom_material_id' => $a->classroom_material_id,
            'material_title' => $a->classroomMaterial?->title ?? 'Learning Material',
            'status' => $a->status,
            'difficulty' => $a->difficulty,
            'question_types' => $a->question_types ?? [],
            'question_count' => (int) $a->question_count,
            'time_limit_minutes' => $a->time_limit_minutes,
            'allowed_attempts' => (int) $a->allowed_attempts,
            'shuffle_questions' => (bool) $a->shuffle_questions,
            'shuffle_choices' => (bool) $a->shuffle_choices,
            'starts_at' => $a->starts_at?->toISOString(),
            'due_at' => $a->due_at?->toISOString(),
            'published_at' => $a->published_at?->toISOString(),
            'closed_at' => $a->closed_at?->toISOString(),
            'students_count' => (int) ($a->classroom?->students_count ?? 0),
            'attempts_count' => (int) ($a->attempts_count ?? 0),
            'completed_count' => (int) ($a->completed_count ?? 0),
            'created_at' => $a->created_at?->toISOString(),
        ];
    }
}
