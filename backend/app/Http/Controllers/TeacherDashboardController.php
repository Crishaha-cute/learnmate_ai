<?php

namespace App\Http\Controllers;

use App\Models\Assignment;
use App\Models\AssignmentSubmission;
use App\Models\Classroom;
use App\Models\ClassroomEnrollment;
use App\Models\ClassroomMaterial;
use App\Models\GeneratedQuiz;
use App\Models\LearningSession;
use App\Models\StudyMaterial;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

class TeacherDashboardController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        $teacher = $request->user();
        $teacherId = $teacher->id;

        $activeClassroomIds = Classroom::query()
            ->where('teacher_id', $teacherId)
            ->whereNull('archived_at')
            ->pluck('id');

        $totalClassrooms = $activeClassroomIds->count();

        $totalStudents = $activeClassroomIds->isEmpty()
            ? 0
            : ClassroomEnrollment::query()
                ->whereIn('classroom_id', $activeClassroomIds)
                ->where('status', 'active')
                ->distinct('student_id')
                ->count('student_id');

        $activeAssignmentIds = $activeClassroomIds->isEmpty()
            ? collect()
            : Assignment::query()
                ->where('teacher_id', $teacherId)
                ->whereIn('classroom_id', $activeClassroomIds)
                ->where('status', 'active')
                ->pluck('id');

        $activeAssignments = $activeAssignmentIds->count();

        $pendingSubmissions = $activeAssignmentIds->isEmpty()
            ? 0
            : LearningSession::query()
                ->whereIn('assignment_id', $activeAssignmentIds)
                ->whereNull('completed_at')
                ->count()
            + AssignmentSubmission::query()
                ->where('status', 'pending')
                ->whereIn('assignment_id', $activeAssignmentIds)
                ->count();

        $classrooms = Classroom::query()
            ->where('teacher_id', $teacherId)
            ->whereNull('archived_at')
            ->withCount(['enrollments as students_count' => fn ($q) => $q->where('status', 'active')])
            ->latest('created_at')
            ->limit(6)
            ->get()
            ->map(fn (Classroom $c) => [
                'id' => $c->id,
                'name' => $c->name,
                'subject' => $c->subject,
                'section' => $c->section,
                'join_code' => $c->join_code,
                'students_count' => (int) $c->students_count,
                'created_at' => $c->created_at?->toISOString(),
            ]);

        $now = Carbon::now();
        $upcomingDeadlines = $activeClassroomIds->isEmpty()
            ? collect()
            : Assignment::query()
                ->where('teacher_id', $teacherId)
                ->whereIn('classroom_id', $activeClassroomIds)
                ->where('status', 'active')
                ->whereNotNull('due_at')
                ->with(['classroom' => fn ($q) => $q->select('id', 'name')->withCount(['enrollments as students_count' => fn ($eq) => $eq->where('status', 'active')])])
                ->withCount([
                    'attempts as submissions_count' => fn ($q) => $q->whereNotNull('completed_at'),
                    'attempts as pending_submissions_count' => fn ($q) => $q->whereNull('completed_at'),
                ])
                ->orderBy('due_at')
                ->limit(6)
                ->get()
                ->map(function (Assignment $assignment) use ($now) {
                    $dueAt = $assignment->due_at;
                    $isOverdue = $dueAt !== null && $dueAt->lt($now);
                    $isDueSoon = $dueAt !== null && ! $isOverdue && $dueAt->lte($now->copy()->addDays(3));

                    return [
                        'id' => $assignment->id,
                        'title' => $assignment->title,
                        'type' => $assignment->type,
                        'classroom_id' => $assignment->classroom_id,
                        'classroom_name' => $assignment->classroom?->name ?? 'Classroom',
                        'due_at' => $dueAt?->toISOString(),
                        'is_overdue' => $isOverdue,
                        'is_due_soon' => $isDueSoon,
                        'submissions_count' => (int) $assignment->submissions_count,
                        'pending_submissions_count' => (int) $assignment->pending_submissions_count,
                        'students_count' => (int) ($assignment->classroom?->students_count ?? 0),
                    ];
                });

        $recentActivity = $this->buildRecentActivity($teacherId, $activeClassroomIds->all());
        $analytics = $this->buildAnalytics($teacherId, $activeClassroomIds->all());

        return response()->json([
            'teacher' => [
                'id' => $teacher->id,
                'name' => $teacher->name,
                'display_name' => $teacher->display_name,
                'email' => $teacher->email,
                'role' => $teacher->role ?? 'teacher',
                'professional_title' => $teacher->professional_title,
                'avatar_url' => $teacher->avatar_path
                    ? '/api/teacher/profile/avatar?v='.($teacher->updated_at?->timestamp ?? time())
                    : null,
                'email_verified_at' => $teacher->email_verified_at,
            ],
            'stats' => [
                'total_classrooms' => $totalClassrooms,
                'total_students' => $totalStudents,
                'active_assignments' => $activeAssignments,
                'pending_submissions' => $pendingSubmissions,
            ],
            'classrooms' => $classrooms->values(),
            'upcoming_deadlines' => $upcomingDeadlines->values(),
            'recent_activity' => $recentActivity,
            'analytics' => $analytics,
        ]);
    }

    /**
     * @param  array<int, int>  $activeClassroomIds
     * @return array<string, mixed>
     */
    private function buildAnalytics(int $teacherId, array $activeClassroomIds): array
    {
        if ($activeClassroomIds === []) {
            return [
                'performance_trend' => [],
                'completion_status' => [],
                'classroom_comparison' => [],
            ];
        }

        $classroomNames = Classroom::query()
            ->whereIn('id', $activeClassroomIds)
            ->pluck('name', 'id');

        $publishedAssignments = Assignment::query()
            ->where('teacher_id', $teacherId)
            ->whereIn('classroom_id', $activeClassroomIds)
            ->whereNotNull('generated_quiz_id')
            ->whereNotNull('published_at')
            ->whereIn('status', ['active', 'closed'])
            ->get(['id', 'classroom_id', 'generated_quiz_id']);

        $quizzes = GeneratedQuiz::query()
            ->whereIn('classroom_id', $activeClassroomIds)
            ->where(function ($q) use ($publishedAssignments) {
                $q->whereNotNull('classroom_material_id')
                    ->orWhereIn('id', $publishedAssignments->pluck('generated_quiz_id')->filter());
            })
            ->get(['id', 'classroom_id'])
            ->keyBy('id');

        $attempts = $quizzes->isEmpty()
            ? collect()
            : LearningSession::query()
                ->where('activity_type', 'generated_quiz')
                ->whereIn('source_id', $quizzes->keys())
                ->get(['id', 'user_id', 'source_id', 'assignment_id', 'started_at', 'completed_at', 'result', 'created_at']);

        $completedAttempts = $attempts->filter(fn (LearningSession $s) => $s->completed_at !== null);
        $inProgressCount = $attempts->filter(fn (LearningSession $s) => $s->completed_at === null)->count();

        $enrollmentsByClass = ClassroomEnrollment::query()
            ->whereIn('classroom_id', $activeClassroomIds)
            ->where('status', 'active')
            ->get(['classroom_id', 'student_id']);

        $totalExpectedPairs = 0;
        $completedPairs = 0;
        foreach ($activeClassroomIds as $cid) {
            $classStudentIds = $enrollmentsByClass->where('classroom_id', $cid)->pluck('student_id')->unique();
            $classAssignIds = $publishedAssignments->where('classroom_id', $cid)->pluck('id');
            if ($classAssignIds->isNotEmpty() && $classStudentIds->isNotEmpty()) {
                $totalExpectedPairs += $classAssignIds->count() * $classStudentIds->count();
                $completedPairs += $completedAttempts
                    ->whereIn('assignment_id', $classAssignIds)
                    ->whereIn('user_id', $classStudentIds)
                    ->map(fn (LearningSession $s) => $s->assignment_id.'|'.$s->user_id)
                    ->unique()
                    ->count();
            }
        }

        $notAttemptedCount = max(0, $totalExpectedPairs - $completedPairs - $inProgressCount);

        $completionStatus = [];
        if ($completedAttempts->count() > 0 || $inProgressCount > 0 || $notAttemptedCount > 0) {
            $completionStatus = [
                ['name' => 'Completed', 'value' => $completedAttempts->count()],
                ['name' => 'In Progress', 'value' => $inProgressCount],
                ['name' => 'Not Attempted', 'value' => $notAttemptedCount],
            ];
        }

        $scoreOf = static function (LearningSession $s): ?float {
            $total = (int) ($s->result['total'] ?? 0);
            if ($s->completed_at === null || $total <= 0) {
                return null;
            }

            return round((((int) ($s->result['score'] ?? 0)) / $total) * 100, 1);
        };

        $performanceTrend = $completedAttempts
            ->filter(fn (LearningSession $s) => $scoreOf($s) !== null)
            ->groupBy(fn (LearningSession $s) => $s->completed_at->toDateString())
            ->sortKeys()
            ->map(function (Collection $dayAttempts, string $date) use ($scoreOf) {
                $scores = $dayAttempts->map($scoreOf)->filter(fn ($v) => $v !== null);

                return [
                    'date' => $date,
                    'average_score' => $scores->isNotEmpty() ? round($scores->avg(), 1) : 0,
                    'attempts' => $dayAttempts->count(),
                ];
            })
            ->values()
            ->all();

        $classroomComparison = collect($activeClassroomIds)->map(function (int $cid) use ($classroomNames, $quizzes, $attempts, $scoreOf, $enrollmentsByClass, $publishedAssignments) {
            $cQuizIds = $quizzes->where('classroom_id', $cid)->keys();
            $cAttempts = $attempts->whereIn('source_id', $cQuizIds);
            $cCompleted = $cAttempts->filter(fn (LearningSession $s) => $s->completed_at !== null);
            $scores = $cCompleted->map($scoreOf)->filter(fn ($v) => $v !== null);

            $cStudentIds = $enrollmentsByClass->where('classroom_id', $cid)->pluck('student_id')->unique();
            $cAssignIds = $publishedAssignments->where('classroom_id', $cid)->pluck('id');
            $eligible = $cStudentIds->count() * $cAssignIds->count();
            $completedUnique = $eligible > 0
                ? $cCompleted->whereIn('assignment_id', $cAssignIds)->whereIn('user_id', $cStudentIds)->map(fn (LearningSession $s) => $s->assignment_id.'|'.$s->user_id)->unique()->count()
                : 0;

            return [
                'classroom_id' => $cid,
                'classroom_name' => $classroomNames->get($cid) ?? 'Classroom',
                'average_score' => $scores->isNotEmpty() ? round($scores->avg(), 1) : 0,
                'completion_rate' => $eligible > 0 ? round(($completedUnique / $eligible) * 100, 1) : 0,
                'attempts' => $cAttempts->count(),
            ];
        })->values()->all();

        return [
            'performance_trend' => $performanceTrend,
            'completion_status' => $completionStatus,
            'classroom_comparison' => $classroomComparison,
        ];
    }

    /**
     * @param  array<int, int>  $activeClassroomIds
     * @return array<int, array<string, mixed>>
     */
    private function buildRecentActivity(int $teacherId, array $activeClassroomIds): array
    {
        $events = collect();

        if ($activeClassroomIds !== []) {
            $enrollments = ClassroomEnrollment::query()
                ->whereIn('classroom_id', $activeClassroomIds)
                ->where('status', 'active')
                ->with(['student:id,name', 'classroom:id,name'])
                ->latest('enrolled_at')
                ->limit(6)
                ->get();

            foreach ($enrollments as $enrollment) {
                $events->push([
                    'id' => 'enrollment-'.$enrollment->id,
                    'type' => 'enrollment',
                    'description' => sprintf(
                        '%s enrolled in %s',
                        $enrollment->student?->name ?? 'A student',
                        $enrollment->classroom?->name ?? 'a classroom',
                    ),
                    'classroom_name' => $enrollment->classroom?->name,
                    'occurred_at' => ($enrollment->enrolled_at ?? $enrollment->created_at)?->toISOString(),
                ]);
            }

            $submissions = AssignmentSubmission::query()
                ->whereHas('assignment', function ($q) use ($teacherId, $activeClassroomIds) {
                    $q->where('teacher_id', $teacherId)
                        ->whereIn('classroom_id', $activeClassroomIds);
                })
                ->with(['student:id,name', 'assignment:id,title,classroom_id', 'assignment.classroom:id,name'])
                ->latest('submitted_at')
                ->limit(6)
                ->get();

            foreach ($submissions as $submission) {
                $events->push([
                    'id' => 'submission-'.$submission->id,
                    'type' => 'submission',
                    'description' => sprintf(
                        '%s submitted "%s"',
                        $submission->student?->name ?? 'A student',
                        $submission->assignment?->title ?? 'an assignment',
                    ),
                    'classroom_name' => $submission->assignment?->classroom?->name,
                    'occurred_at' => ($submission->submitted_at ?? $submission->created_at)?->toISOString(),
                ]);
            }

            $completedAssessments = Assignment::query()
                ->where('teacher_id', $teacherId)
                ->whereIn('classroom_id', $activeClassroomIds)
                ->where('type', 'assessment')
                ->where('status', 'completed')
                ->with('classroom:id,name')
                ->latest('updated_at')
                ->limit(6)
                ->get();

            foreach ($completedAssessments as $assessment) {
                $events->push([
                    'id' => 'assessment-'.$assessment->id,
                    'type' => 'assessment',
                    'description' => sprintf('Assessment "%s" completed', $assessment->title),
                    'classroom_name' => $assessment->classroom?->name,
                    'occurred_at' => ($assessment->updated_at ?? $assessment->created_at)?->toISOString(),
                ]);
            }
        }

        $classroomMaterials = $activeClassroomIds === []
            ? collect()
            : ClassroomMaterial::query()
                ->whereIn('classroom_id', $activeClassroomIds)
                ->with('classroom:id,name')
                ->latest('created_at')
                ->limit(6)
                ->get(['id', 'classroom_id', 'title', 'created_at']);

        foreach ($classroomMaterials as $material) {
            $events->push([
                'id' => 'classroom-material-'.$material->id,
                'type' => 'material',
                'description' => sprintf('Uploaded "%s"', $material->title),
                'classroom_name' => $material->classroom?->name,
                'occurred_at' => $material->created_at?->toISOString(),
            ]);
        }

        $materials = StudyMaterial::query()
            ->where('user_id', $teacherId)
            ->latest('created_at')
            ->limit(6)
            ->get(['id', 'title', 'created_at']);

        foreach ($materials as $material) {
            $events->push([
                'id' => 'material-'.$material->id,
                'type' => 'material',
                'description' => sprintf('Uploaded learning material "%s"', $material->title),
                'classroom_name' => null,
                'occurred_at' => $material->created_at?->toISOString(),
            ]);
        }

        return $events
            ->filter(fn (array $item) => ! empty($item['occurred_at']))
            ->sortByDesc('occurred_at')
            ->take(8)
            ->values()
            ->all();
    }
}
