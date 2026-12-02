<?php

namespace App\Services;

use App\Models\Assignment;
use App\Models\Classroom;
use App\Models\ClassroomEnrollment;
use App\Models\ClassroomMaterial;
use App\Models\LearningSession;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class NotificationService
{
    public function notifyClassroomMaterialAdded(Classroom $classroom, ClassroomMaterial $material): void
    {
        $studentIds = $this->activeEnrolledStudentIds($classroom);
        $this->notifyUsers(
            $studentIds,
            'classroom_material_added',
            [
                'title' => 'New Learning Material',
                'message' => "New learning material added: {$material->title} in {$classroom->name}.",
                'classroom_id' => $classroom->id,
                'classroom_name' => $classroom->name,
                'material_id' => $material->id,
                'action_url' => "/student/classrooms/{$classroom->id}?tab=materials&material={$material->id}",
            ],
            "material_added:{$material->id}"
        );
    }

    public function notifyClassroomMaterialUpdated(Classroom $classroom, ClassroomMaterial $material): void
    {
        $studentIds = $this->activeEnrolledStudentIds($classroom);
        $this->notifyUsers(
            $studentIds,
            'classroom_material_updated',
            [
                'title' => 'Material Updated',
                'message' => "Learning material updated: {$material->title} in {$classroom->name}.",
                'classroom_id' => $classroom->id,
                'classroom_name' => $classroom->name,
                'material_id' => $material->id,
                'action_url' => "/student/classrooms/{$classroom->id}?tab=materials&material={$material->id}",
            ]
        );
    }

    public function notifyClassroomMaterialRemoved(Classroom $classroom, int $materialId, string $materialTitle): void
    {
        $studentIds = $this->activeEnrolledStudentIds($classroom);
        $this->notifyUsers(
            $studentIds,
            'classroom_material_removed',
            [
                'title' => 'Material Removed',
                'message' => "\"{$materialTitle}\" was removed from {$classroom->name}.",
                'classroom_id' => $classroom->id,
                'classroom_name' => $classroom->name,
                'material_id' => null,
                'action_url' => "/student/classrooms/{$classroom->id}?tab=materials",
            ],
            "material_removed:{$materialId}"
        );
    }

    public function notifyClassroomQuizPublished(Classroom $classroom, Assignment $assignment): void
    {
        $studentIds = $this->activeEnrolledStudentIds($classroom);
        $this->notifyUsers(
            $studentIds,
            'classroom_quiz_published',
            [
                'title' => 'New Quiz Available',
                'message' => "A new quiz is available in {$classroom->name}: {$assignment->title}.",
                'classroom_id' => $classroom->id,
                'classroom_name' => $classroom->name,
                'assignment_id' => $assignment->id,
                'action_url' => "/student/classrooms/{$classroom->id}?tab=quizzes&quiz={$assignment->id}",
            ],
            "quiz_published:{$assignment->id}"
        );
    }

    public function notifyStudentJoinedClassroom(Classroom $classroom, User $student): void
    {
        if ($classroom->teacher_id && $classroom->teacher_id !== $student->id) {
            $this->notifyUsers(
                collect([$classroom->teacher_id]),
                'classroom_student_joined',
                [
                    'title' => 'Student Joined Classroom',
                    'message' => "{$student->name} joined {$classroom->name}.",
                    'classroom_id' => $classroom->id,
                    'classroom_name' => $classroom->name,
                    'student_id' => $student->id,
                    'action_url' => "/teacher/classrooms/{$classroom->id}",
                ]
            );
        }

        $this->notifyUsers(
            collect([$student->id]),
            'classroom_joined',
            [
                'title' => 'Joined Classroom',
                'message' => "You joined {$classroom->name}.",
                'classroom_id' => $classroom->id,
                'classroom_name' => $classroom->name,
                'action_url' => "/student/classrooms/{$classroom->id}",
            ]
        );
    }

    public function notifyQuizCompleted(Assignment $assignment, User $student, LearningSession $session, int $score, int $total): void
    {
        if (! $assignment->teacher_id || $assignment->teacher_id === $student->id) {
            return;
        }

        $classroomName = $assignment->classroom?->name ?? 'your classroom';
        $this->notifyUsers(
            collect([$assignment->teacher_id]),
            'classroom_quiz_completed',
            [
                'title' => 'Quiz Submitted',
                'message' => "{$student->name} completed \"{$assignment->title}\" ({$score}/{$total}) in {$classroomName}.",
                'classroom_id' => $assignment->classroom_id,
                'classroom_name' => $classroomName,
                'assignment_id' => $assignment->id,
                'student_id' => $student->id,
                'action_url' => "/teacher/quizzes/{$assignment->id}",
            ],
            "quiz_completed:{$session->id}"
        );
    }

    public function notifyPasswordChanged(User $user): void
    {
        $this->notifyUsers(
            collect([$user->id]),
            'account_security',
            [
                'title' => 'Password Updated',
                'message' => 'Your account password was changed. If this was not you, reset your password immediately.',
                'action_url' => $user->isTeacher() ? '/teacher/profile' : '/profile',
            ]
        );
    }

    /**
     * Query ONLY active enrolled student IDs for the given classroom.
     *
     * @return Collection<int, int>
     */
    private function activeEnrolledStudentIds(Classroom $classroom): Collection
    {
        if ($classroom->archived_at !== null) {
            return collect();
        }

        return ClassroomEnrollment::query()
            ->where('classroom_id', $classroom->id)
            ->where('status', 'active')
            ->where('student_id', '!=', $classroom->teacher_id)
            ->whereHas('student', fn ($q) => $q->where('role', User::ROLE_STUDENT))
            ->pluck('student_id')
            ->unique()
            ->values();
    }

    /**
     * @param  Collection<int, int>  $userIds
     * @param  array<string, mixed>  $data
     */
    private function notifyUsers(Collection $userIds, string $type, array $data, ?string $dedupeKey = null): void
    {
        $recipientIds = $userIds->filter(fn ($id) => is_int($id) && $id > 0)->unique()->values();
        if ($recipientIds->isEmpty()) {
            return;
        }

        $now = now();
        $encodedData = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);

        if ($dedupeKey !== null) {
            $existing = DB::table('notifications')
                ->where('notifiable_type', User::class)
                ->whereIn('notifiable_id', $recipientIds)
                ->where('dedupe_key', $dedupeKey)
                ->pluck('notifiable_id');

            $recipientIds = $recipientIds->diff($existing)->values();
            if ($recipientIds->isEmpty()) {
                return;
            }
        }

        $rows = $recipientIds->map(fn (int $userId) => [
            'id' => (string) Str::uuid(),
            'type' => $type,
            'notifiable_type' => User::class,
            'notifiable_id' => $userId,
            'data' => $encodedData,
            'dedupe_key' => $dedupeKey,
            'read_at' => null,
            'created_at' => $now,
            'updated_at' => $now,
        ])->all();

        DB::table('notifications')->insert($rows);
    }
}
