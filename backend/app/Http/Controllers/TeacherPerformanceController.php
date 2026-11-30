<?php

namespace App\Http\Controllers;

use App\Models\Assignment;
use App\Models\Classroom;
use App\Models\ClassroomEnrollment;
use App\Models\ClassroomMaterial;
use App\Models\GeneratedQuiz;
use App\Models\LearningSession;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Validation\Rule;

class TeacherPerformanceController extends Controller
{
    public function overview(Request $request): JsonResponse
    {
        return response()->json($this->buildOverviewPayload($request));
    }

    public function classroom(Request $request, int $id): JsonResponse
    {
        $classroom = Classroom::query()
            ->where('teacher_id', $request->user()->id)
            ->findOrFail($id);

        $request->merge(['classroom_id' => $classroom->id]);

        return response()->json($this->buildOverviewPayload($request, $classroom));
    }

    public function material(Request $request, int $id): JsonResponse
    {
        $teacherId = $request->user()->id;
        $material = ClassroomMaterial::query()
            ->with('classroom:id,teacher_id,name,subject,section')
            ->findOrFail($id);

        if (! $material->classroom || $material->classroom->teacher_id !== $teacherId) {
            abort(403, 'Forbidden.');
        }

        $quizzes = GeneratedQuiz::query()
            ->where('classroom_material_id', $material->id)
            ->get(['id', 'user_id', 'classroom_id', 'classroom_material_id', 'title', 'difficulty', 'questions', 'created_at'])
            ->keyBy('id');

        $attempts = $quizzes->isEmpty()
            ? collect()
            : LearningSession::query()
                ->where('activity_type', 'generated_quiz')
                ->whereIn('source_id', $quizzes->keys())
                ->with('user:id,name,email')
                ->latest('created_at')
                ->get();

        $summary = $this->summarizeAttempts($attempts);
        $missedTopics = $this->extractMissedTopics($attempts, $quizzes, [$material->id => $material->title]);

        $attemptRows = $attempts->map(function (LearningSession $session) use ($quizzes) {
            $quiz = $quizzes->get($session->source_id);
            $pct = $this->scorePercent($session);

            return [
                'session_id' => $session->id,
                'student_id' => $session->user_id,
                'student_name' => $session->user?->name ?? 'Student',
                'student_email' => $session->user?->email ?? '',
                'quiz_title' => $quiz?->title ?? $session->title,
                'difficulty' => $quiz?->difficulty ?? 'medium',
                'score' => $session->result['score'] ?? null,
                'total' => $session->result['total'] ?? null,
                'percentage' => $pct,
                'completed' => $session->completed_at !== null,
                'attempted_at' => ($session->completed_at ?? $session->started_at ?? $session->created_at)?->toISOString(),
            ];
        })->values();

        return response()->json([
            'material' => [
                'id' => $material->id,
                'title' => $material->title,
                'file_type' => $material->file_type,
                'classroom_id' => $material->classroom_id,
                'classroom_name' => $material->classroom->name,
                'created_at' => $material->created_at?->toISOString(),
            ],
            'summary' => $summary,
            'missed_topics' => $missedTopics,
            'attempts' => $attemptRows,
        ]);
    }

    public function student(Request $request, int $id): JsonResponse
    {
        $teacherId = $request->user()->id;

        $teacherClassrooms = Classroom::query()
            ->where('teacher_id', $teacherId)
            ->pluck('name', 'id');

        $enrolledClassroomIds = ClassroomEnrollment::query()
            ->whereIn('classroom_id', $teacherClassrooms->keys())
            ->where('student_id', $id)
            ->where('status', 'active')
            ->pluck('classroom_id');

        if ($enrolledClassroomIds->isEmpty()) {
            abort(404, 'Student not found in your classrooms.');
        }

        $student = User::query()->select(['id', 'name', 'email'])->findOrFail($id);

        $quizzes = GeneratedQuiz::query()
            ->where('user_id', $student->id)
            ->whereIn('classroom_id', $enrolledClassroomIds)
            ->with('classroomMaterial:id,title')
            ->get(['id', 'classroom_id', 'classroom_material_id', 'title', 'difficulty', 'questions', 'created_at'])
            ->keyBy('id');

        $attempts = $quizzes->isEmpty()
            ? collect()
            : LearningSession::query()
                ->where('user_id', $student->id)
                ->where('activity_type', 'generated_quiz')
                ->whereIn('source_id', $quizzes->keys())
                ->latest('created_at')
                ->get();

        $summary = $this->summarizeAttempts($attempts);
        $materialTitles = $quizzes->mapWithKeys(fn (GeneratedQuiz $q) => [
            $q->classroom_material_id => $q->classroomMaterial?->title ?? $q->title,
        ])->all();
        $missedTopics = $this->extractMissedTopics($attempts, $quizzes, $materialTitles);

        $history = $attempts->map(function (LearningSession $session) use ($quizzes, $teacherClassrooms) {
            $quiz = $quizzes->get($session->source_id);
            $questions = $quiz?->questions ?? [];
            $resultQuestions = $session->result['questions'] ?? [];
            $breakdown = [];
            foreach ($resultQuestions as $idx => $rq) {
                $breakdown[] = [
                    'prompt' => $questions[$idx]['prompt'] ?? 'Question '.($idx + 1),
                    'correct' => (bool) ($rq['correct'] ?? false),
                    'student_answer' => (string) ($rq['answer'] ?? ''),
                    'expected' => is_array($rq['expected'] ?? null) ? $rq['expected'] : [],
                    'explanation' => (string) ($rq['explanation'] ?? ''),
                ];
            }

            return [
                'session_id' => $session->id,
                'quiz_title' => $quiz?->title ?? $session->title,
                'difficulty' => $quiz?->difficulty ?? 'medium',
                'classroom_id' => $quiz?->classroom_id,
                'classroom_name' => $quiz?->classroom_id ? ($teacherClassrooms->get($quiz->classroom_id) ?? 'Classroom') : null,
                'material_id' => $quiz?->classroom_material_id,
                'material_title' => $quiz?->classroomMaterial?->title,
                'score' => $session->result['score'] ?? null,
                'total' => $session->result['total'] ?? null,
                'percentage' => $this->scorePercent($session),
                'completed' => $session->completed_at !== null,
                'attempted_at' => ($session->completed_at ?? $session->started_at ?? $session->created_at)?->toISOString(),
                'questions' => $breakdown,
            ];
        })->values();

        $scoreProgression = $attempts
            ->filter(fn (LearningSession $s) => $s->completed_at !== null && $this->scorePercent($s) !== null)
            ->sortBy('completed_at')
            ->map(fn (LearningSession $s) => [
                'date' => $s->completed_at->toDateString(),
                'quiz_title' => $quizzes->get($s->source_id)?->title ?? $s->title,
                'percentage' => $this->scorePercent($s),
            ])
            ->values();

        $scoreDistribution = $this->buildScoreDistribution($attempts);
        $answerBreakdown = $this->buildAnswerBreakdown($attempts);
        $activityOverTime = $attempts
            ->groupBy(fn (LearningSession $s) => ($s->completed_at ?? $s->started_at ?? $s->created_at)?->toDateString() ?? '')
            ->filter(fn ($group, $date) => $date !== '')
            ->sortKeys()
            ->map(fn (Collection $group, string $date) => [
                'date' => $date,
                'attempts' => $group->count(),
            ])
            ->values();

        return response()->json([
            'student' => [
                'id' => $student->id,
                'name' => $student->name,
                'email' => $student->email,
                'classrooms' => $enrolledClassroomIds->map(fn ($cid) => [
                    'id' => $cid,
                    'name' => $teacherClassrooms->get($cid) ?? 'Classroom',
                ])->values(),
            ],
            'summary' => $summary,
            'score_progression' => $scoreProgression,
            'score_distribution' => $scoreDistribution,
            'answer_breakdown' => $answerBreakdown,
            'activity_over_time' => $activityOverTime,
            'topics_to_improve' => $missedTopics,
            'history' => $history,
        ]);
    }

    private function buildOverviewPayload(Request $request, ?Classroom $lockedClassroom = null): array
    {
        $teacherId = $request->user()->id;

        $data = $request->validate([
            'classroom_id' => ['nullable', 'integer'],
            'material_id' => ['nullable', 'integer'],
            'student_id' => ['nullable', 'integer'],
            'question_type' => ['nullable', Rule::in(['multiple_choice', 'multiple_answer', 'true_false'])],
            'date_from' => ['nullable', 'date'],
            'date_to' => ['nullable', 'date'],
        ]);

        $teacherClassrooms = Classroom::query()
            ->where('teacher_id', $teacherId)
            ->whereNull('archived_at')
            ->orderBy('name')
            ->get(['id', 'name', 'subject', 'section']);

        $allowedClassroomIds = $teacherClassrooms->pluck('id')->all();

        $selectedClassroomId = $lockedClassroom?->id ?? (isset($data['classroom_id']) ? (int) $data['classroom_id'] : null);
        if ($selectedClassroomId !== null && ! in_array($selectedClassroomId, $allowedClassroomIds, true)) {
            abort(403, 'Forbidden.');
        }

        $scopedClassroomIds = $selectedClassroomId !== null ? [$selectedClassroomId] : $allowedClassroomIds;

        $materialsList = $scopedClassroomIds === []
            ? collect()
            : ClassroomMaterial::query()
                ->whereIn('classroom_id', $scopedClassroomIds)
                ->with('classroom:id,name')
                ->orderBy('title')
                ->get(['id', 'classroom_id', 'title', 'file_type']);

        $selectedMaterialId = isset($data['material_id']) ? (int) $data['material_id'] : null;
        if ($selectedMaterialId !== null && ! $materialsList->pluck('id')->contains($selectedMaterialId)) {
            abort(403, 'Forbidden.');
        }

        $enrollments = $scopedClassroomIds === []
            ? collect()
            : ClassroomEnrollment::query()
                ->whereIn('classroom_id', $scopedClassroomIds)
                ->where('status', 'active')
                ->with('student:id,name,email')
                ->get();

        $uniqueStudents = $enrollments
            ->pluck('student')
            ->filter()
            ->unique('id')
            ->sortBy('name')
            ->values();

        $selectedStudentId = isset($data['student_id']) ? (int) $data['student_id'] : null;
        if ($selectedStudentId !== null && ! $uniqueStudents->pluck('id')->contains($selectedStudentId)) {
            abort(403, 'Forbidden.');
        }

        $assignedQuizIds = $scopedClassroomIds === []
            ? collect()
            : Assignment::query()
                ->whereIn('classroom_id', $scopedClassroomIds)
                ->whereNotNull('generated_quiz_id')
                ->pluck('generated_quiz_id');

        $quizQuery = GeneratedQuiz::query()
            ->whereIn('classroom_id', $scopedClassroomIds ?: [-1])
            ->where(function ($q) use ($assignedQuizIds) {
                $q->whereNotNull('classroom_material_id');
                if ($assignedQuizIds->isNotEmpty()) {
                    $q->orWhereIn('id', $assignedQuizIds);
                }
            });

        if ($selectedMaterialId !== null) {
            $quizQuery->where('classroom_material_id', $selectedMaterialId);
        }

        $selectedQuestionType = $data['question_type'] ?? null;

        $quizzes = $quizQuery->get(['id', 'user_id', 'classroom_id', 'classroom_material_id', 'title', 'difficulty', 'formats', 'questions', 'created_at'])->keyBy('id');

        if ($selectedQuestionType !== null) {
            $quizzes = $quizzes->filter(function (GeneratedQuiz $q) use ($selectedQuestionType) {
                $questions = $q->questions ?? [];
                foreach ($questions as $question) {
                    if (($question['type'] ?? '') === $selectedQuestionType) {
                        return true;
                    }
                }

                return false;
            });
        }

        $attemptsQuery = LearningSession::query()
            ->where('activity_type', 'generated_quiz')
            ->whereIn('source_id', $quizzes->isEmpty() ? ['__none__'] : $quizzes->keys());

        if ($selectedStudentId !== null) {
            $attemptsQuery->where('user_id', $selectedStudentId);
        }

        if (! empty($data['date_from'])) {
            $from = Carbon::parse($data['date_from'])->startOfDay();
            $attemptsQuery->whereRaw('COALESCE(completed_at, started_at, created_at) >= ?', [$from]);
        }
        if (! empty($data['date_to'])) {
            $to = Carbon::parse($data['date_to'])->endOfDay();
            $attemptsQuery->whereRaw('COALESCE(completed_at, started_at, created_at) <= ?', [$to]);
        }

        $attempts = $quizzes->isEmpty() ? collect() : $attemptsQuery->latest('created_at')->get();

        if ($selectedQuestionType !== null) {
            $attempts = $attempts->map(function (LearningSession $session) use ($quizzes, $selectedQuestionType) {
                if ($session->completed_at === null || ! is_array($session->result)) {
                    return $session;
                }
                $quiz = $quizzes->get($session->source_id);
                $questions = $quiz?->questions ?? [];
                $resultQuestions = $session->result['questions'] ?? [];
                $filteredQuestions = [];
                $score = 0;
                $total = 0;
                foreach ($resultQuestions as $idx => $rq) {
                    if (($questions[$idx]['type'] ?? '') !== $selectedQuestionType) {
                        continue;
                    }
                    $total++;
                    if (! empty($rq['correct'])) {
                        $score++;
                    }
                    $filteredQuestions[$idx] = $rq;
                }
                $cloned = clone $session;
                $cloned->result = ['score' => $score, 'total' => $total, 'questions' => $filteredQuestions];

                return $cloned;
            });
        }

        $summary = $this->summarizeAttempts($attempts);
        $enrolledIds = $uniqueStudents->pluck('id')->all();
        $attemptedStudentIds = $attempts->pluck('user_id')->unique()->values()->all();
        $notAttemptedStudents = $uniqueStudents
            ->reject(fn (User $s) => in_array($s->id, $attemptedStudentIds, true))
            ->map(fn (User $s) => ['id' => $s->id, 'name' => $s->name, 'email' => $s->email])
            ->values();

        $summary['total_enrolled_students'] = count($enrolledIds);
        $summary['not_attempted_count'] = $notAttemptedStudents->count();

        // Score distribution
        $buckets = [
            ['label' => '0–49%', 'count' => 0],
            ['label' => '50–69%', 'count' => 0],
            ['label' => '70–84%', 'count' => 0],
            ['label' => '85–100%', 'count' => 0],
        ];
        foreach ($attempts as $attempt) {
            $pct = $this->scorePercent($attempt);
            if ($pct === null) {
                continue;
            }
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

        // Performance trend over time (by completion date)
        $trend = $attempts
            ->filter(fn (LearningSession $s) => $s->completed_at !== null && $this->scorePercent($s) !== null)
            ->groupBy(fn (LearningSession $s) => $s->completed_at->toDateString())
            ->sortKeys()
            ->map(function (Collection $dayAttempts, string $date) {
                $scores = $dayAttempts->map(fn (LearningSession $s) => $this->scorePercent($s))->filter(fn ($v) => $v !== null);

                return [
                    'date' => $date,
                    'attempts' => $dayAttempts->count(),
                    'average_score' => $scores->isNotEmpty() ? round($scores->avg(), 1) : 0,
                ];
            })
            ->values();

        // Material breakdown
        $materialTitleMap = $materialsList->pluck('title', 'id')->all();
        $materialsBreakdown = $materialsList->map(function (ClassroomMaterial $mat) use ($quizzes, $attempts) {
            $matQuizIds = $quizzes->where('classroom_material_id', $mat->id)->keys();
            $matAttempts = $attempts->whereIn('source_id', $matQuizIds);
            $matSummary = $this->summarizeAttempts($matAttempts);

            return [
                'material_id' => $mat->id,
                'title' => $mat->title,
                'file_type' => $mat->file_type,
                'classroom_id' => $mat->classroom_id,
                'classroom_name' => $mat->classroom?->name ?? 'Classroom',
                'students_count' => $matSummary['students_attempted'],
                'total_attempts' => $matSummary['total_attempts'],
                'completed_attempts' => $matSummary['completed_attempts'],
                'average_score' => $matSummary['average_score'],
                'completion_rate' => $matSummary['completion_rate'],
            ];
        })->values();

        // Student breakdown (deduplicating best completed attempt per quiz for leaderboard accuracy)
        $studentsBreakdown = $uniqueStudents->map(function (User $student) use ($attempts) {
            $stAttempts = $attempts->where('user_id', $student->id);
            $stSummary = $this->summarizeAttempts($stAttempts);
            $last = $stAttempts->first();

            $bestPerQuiz = $stAttempts
                ->filter(fn (LearningSession $s) => $s->completed_at !== null && is_array($s->result))
                ->groupBy(fn (LearningSession $s) => (string) ($s->assignment_id ?? $s->source_id))
                ->map(fn (Collection $group) => $group->sortByDesc(fn (LearningSession $s) => (int) ($s->result['score'] ?? 0))->first())
                ->filter();

            $bestScores = $bestPerQuiz
                ->map(fn (LearningSession $s) => $this->scorePercent($s))
                ->filter(fn ($v) => $v !== null);

            $breakdown = $this->buildAnswerBreakdown($bestPerQuiz);

            return [
                'id' => $student->id,
                'name' => $student->name,
                'email' => $student->email,
                'attempts_count' => $stSummary['total_attempts'],
                'completed_count' => $bestPerQuiz->count(),
                'average_score' => $bestScores->isNotEmpty() ? round($bestScores->avg(), 1) : null,
                'highest_score' => $stSummary['highest_score'],
                'total_correct_answers' => $breakdown['correct'],
                'total_answered_questions' => $breakdown['answered'],
                'accuracy_rate' => $breakdown['accuracy_rate'],
                'last_activity_at' => $last ? ($last->completed_at ?? $last->started_at ?? $last->created_at)?->toISOString() : null,
            ];
        })->values();

        $missedTopics = $this->extractMissedTopics($attempts, $quizzes, $materialTitleMap);
        $answerBreakdown = $this->buildAnswerBreakdown($attempts);

        $classroomComparison = $teacherClassrooms->map(function (Classroom $c) use ($quizzes, $attempts) {
            $cQuizIds = $quizzes->where('classroom_id', $c->id)->keys();
            $cAttempts = $attempts->whereIn('source_id', $cQuizIds);
            $cSummary = $this->summarizeAttempts($cAttempts);

            return [
                'classroom_id' => $c->id,
                'classroom_name' => $c->name,
                'average_score' => $cSummary['average_score'] ?? 0,
                'completion_rate' => $cSummary['completion_rate'] ?? 0,
                'attempts_count' => $cSummary['total_attempts'],
            ];
        })->values();

        $rank = 1;
        $leaderboard = $studentsBreakdown
            ->sort(function (array $a, array $b) {
                $aHas = $a['completed_count'] > 0 ? 1 : 0;
                $bHas = $b['completed_count'] > 0 ? 1 : 0;
                if ($aHas !== $bHas) {
                    return $bHas <=> $aHas;
                }

                return [$b['total_correct_answers'], $b['accuracy_rate'] ?? -1, $b['completed_count']]
                    <=> [$a['total_correct_answers'], $a['accuracy_rate'] ?? -1, $a['completed_count']];
            })
            ->map(function (array $row) use (&$rank) {
                $row['rank'] = $row['completed_count'] > 0 ? $rank++ : null;

                return $row;
            })
            ->values();

        return [
            'summary' => $summary,
            'score_distribution' => $buckets,
            'trend' => $trend,
            'classroom_comparison' => $classroomComparison,
            'answer_breakdown' => $answerBreakdown,
            'leaderboard' => $leaderboard,
            'materials' => $materialsBreakdown,
            'students' => $studentsBreakdown,
            'not_attempted_students' => $notAttemptedStudents,
            'missed_topics' => $missedTopics,
            'filters' => [
                'classrooms' => $teacherClassrooms->map(fn (Classroom $c) => [
                    'id' => $c->id,
                    'name' => $c->name,
                    'subject' => $c->subject,
                ])->values(),
                'materials' => $materialsList->map(fn (ClassroomMaterial $m) => [
                    'id' => $m->id,
                    'title' => $m->title,
                    'classroom_id' => $m->classroom_id,
                ])->values(),
                'students' => $uniqueStudents->map(fn (User $s) => [
                    'id' => $s->id,
                    'name' => $s->name,
                ])->values(),
            ],
        ];
    }

    private function summarizeAttempts(Collection $attempts): array
    {
        $total = $attempts->count();
        $completed = $attempts->filter(fn (LearningSession $s) => $s->completed_at !== null);
        $completedCount = $completed->count();

        $scores = $completed
            ->map(fn (LearningSession $s) => $this->scorePercent($s))
            ->filter(fn ($v) => $v !== null);

        return [
            'students_attempted' => $attempts->pluck('user_id')->unique()->count(),
            'total_attempts' => $total,
            'completed_attempts' => $completedCount,
            'average_score' => $scores->isNotEmpty() ? round($scores->avg(), 1) : null,
            'completion_rate' => $total > 0 ? round(($completedCount / $total) * 100, 1) : null,
            'highest_score' => $scores->isNotEmpty() ? round((float) $scores->max(), 1) : null,
            'lowest_score' => $scores->isNotEmpty() ? round((float) $scores->min(), 1) : null,
        ];
    }

    private function scorePercent(LearningSession $session): ?float
    {
        if ($session->completed_at === null || ! is_array($session->result)) {
            return null;
        }
        $total = (int) ($session->result['total'] ?? 0);
        if ($total <= 0) {
            return null;
        }
        $score = (int) ($session->result['score'] ?? 0);

        return round(($score / $total) * 100, 1);
    }

    /**
     * @return array<int, array{label: string, count: int}>
     */
    private function buildScoreDistribution(Collection $attempts): array
    {
        $buckets = [
            ['label' => '0–49%', 'count' => 0],
            ['label' => '50–69%', 'count' => 0],
            ['label' => '70–84%', 'count' => 0],
            ['label' => '85–100%', 'count' => 0],
        ];
        foreach ($attempts as $attempt) {
            $pct = $this->scorePercent($attempt);
            if ($pct === null) {
                continue;
            }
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

        return $buckets;
    }

    /**
     * @return array{correct: int, incorrect: int, answered: int, accuracy_rate: float|null}
     */
    private function buildAnswerBreakdown(Collection $attempts): array
    {
        $correct = 0;
        $incorrect = 0;
        foreach ($attempts as $attempt) {
            if ($attempt->completed_at === null || ! is_array($attempt->result)) {
                continue;
            }
            foreach ($attempt->result['questions'] ?? [] as $rq) {
                $answerText = trim((string) ($rq['answer'] ?? ''));
                if ($answerText === '') {
                    continue;
                }
                if (! empty($rq['correct'])) {
                    $correct++;
                } else {
                    $incorrect++;
                }
            }
        }

        $answered = $correct + $incorrect;

        return [
            'correct' => $correct,
            'incorrect' => $incorrect,
            'answered' => $answered,
            'accuracy_rate' => $answered > 0 ? round(($correct / $answered) * 100, 1) : null,
        ];
    }

    /**
     * @param  array<int|string, string>  $materialTitles
     * @return array<int, array<string, mixed>>
     */
    private function extractMissedTopics(Collection $attempts, Collection $quizzes, array $materialTitles): array
    {
        $stats = [];

        foreach ($attempts as $attempt) {
            if ($attempt->completed_at === null || ! is_array($attempt->result)) {
                continue;
            }
            $quiz = $quizzes->get($attempt->source_id);
            if (! $quiz) {
                continue;
            }
            $questions = $quiz->questions ?? [];
            $resultQuestions = $attempt->result['questions'] ?? [];

            foreach ($resultQuestions as $index => $rq) {
                $prompt = trim((string) ($questions[$index]['prompt'] ?? ''));
                if ($prompt === '') {
                    continue;
                }
                $key = md5($quiz->classroom_material_id.'|'.$prompt);
                if (! isset($stats[$key])) {
                    $stats[$key] = [
                        'prompt' => $prompt,
                        'material_id' => $quiz->classroom_material_id,
                        'material_title' => $materialTitles[$quiz->classroom_material_id] ?? $quiz->title,
                        'miss_count' => 0,
                        'attempt_count' => 0,
                    ];
                }
                $stats[$key]['attempt_count']++;
                if (empty($rq['correct'])) {
                    $stats[$key]['miss_count']++;
                }
            }
        }

        return collect($stats)
            ->filter(fn (array $row) => $row['miss_count'] > 0)
            ->map(function (array $row) {
                $row['miss_rate'] = $row['attempt_count'] > 0
                    ? round(($row['miss_count'] / $row['attempt_count']) * 100, 1)
                    : 0;

                return $row;
            })
            ->sortByDesc('miss_count')
            ->take(8)
            ->values()
            ->all();
    }
}
