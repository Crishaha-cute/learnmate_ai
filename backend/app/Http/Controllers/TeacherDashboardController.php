<?php

namespace App\Http\Controllers;

use App\Models\Assignment;
use App\Models\AssignmentSubmission;
use App\Models\Classroom;
use App\Models\ClassroomEnrollment;
use App\Models\ClassroomMaterial;
use App\Models\StudyMaterial;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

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

        $activeAssignments = $activeClassroomIds->isEmpty()
            ? 0
            : Assignment::query()
                ->where('teacher_id', $teacherId)
                ->whereIn('classroom_id', $activeClassroomIds)
                ->where('status', 'active')
                ->count();

        $pendingSubmissions = $activeClassroomIds->isEmpty()
            ? 0
            : AssignmentSubmission::query()
                ->where('status', 'pending')
                ->whereHas('assignment', function ($q) use ($teacherId, $activeClassroomIds) {
                    $q->where('teacher_id', $teacherId)
                        ->whereIn('classroom_id', $activeClassroomIds);
                })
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
                    'submissions as submissions_count',
                    'submissions as pending_submissions_count' => fn ($q) => $q->where('status', 'pending'),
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
        ]);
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
