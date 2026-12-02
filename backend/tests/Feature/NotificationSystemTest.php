<?php

namespace Tests\Feature;

use App\Models\Classroom;
use App\Models\ClassroomEnrollment;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class NotificationSystemTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        if (config('database.default') !== 'sqlite' || config('database.connections.sqlite.database') !== ':memory:') {
            throw new \LogicException('Feature tests require isolated SQLite.');
        }
        $this->artisan('migrate', ['--no-interaction' => true])->assertExitCode(0);
        Storage::fake('local');
    }

    private function createUser(string $role, string $name = 'User'): User
    {
        $user = User::factory()->create(['name' => $name, 'role' => $role]);
        if ($role === User::ROLE_STUDENT) {
            $user->pet()->create(['species' => 'dragon', 'name' => 'Atlas']);
        }

        return $user;
    }

    private function createClassroom(User $teacher, string $name): Classroom
    {
        return Classroom::create([
            'teacher_id' => $teacher->id,
            'name' => $name,
            'subject' => 'CS',
            'join_code' => Classroom::generateUniqueJoinCode(),
            'join_code_enabled' => true,
        ]);
    }

    private function enroll(Classroom $classroom, User $student, string $status = 'active'): ClassroomEnrollment
    {
        return ClassroomEnrollment::create([
            'classroom_id' => $classroom->id,
            'student_id' => $student->id,
            'status' => $status,
            'enrolled_at' => now(),
        ]);
    }

    private function quizQuestions(): array
    {
        return [
            [
                'type' => 'true_false',
                'prompt' => 'HTTP is stateless.',
                'options' => ['True', 'False'],
                'answers' => ['True'],
                'explanation' => 'Each request is independent.',
            ],
        ];
    }

    public function test_classroom_material_upload_notifies_only_active_enrolled_students(): void
    {
        $teacherA = $this->createUser(User::ROLE_TEACHER, 'Teacher A');
        $teacherB = $this->createUser(User::ROLE_TEACHER, 'Teacher B');
        $classroomA = $this->createClassroom($teacherA, 'Classroom A');
        $classroomB = $this->createClassroom($teacherB, 'Classroom B');

        $enrolledA = $this->createUser(User::ROLE_STUDENT, 'Student A');
        $enrolledB = $this->createUser(User::ROLE_STUDENT, 'Student B');
        $outsider = $this->createUser(User::ROLE_STUDENT, 'Outsider');
        $removed = $this->createUser(User::ROLE_STUDENT, 'Removed');

        $this->enroll($classroomA, $enrolledA, 'active');
        $this->enroll($classroomB, $enrolledB, 'active');
        $this->enroll($classroomA, $removed, 'removed');

        $this->actingAs($teacherA, 'sanctum')
            ->post("/api/teacher/classrooms/{$classroomA->id}/materials", [
                'title' => 'Introduction to Programming',
                'file' => UploadedFile::fake()->createWithContent('intro.txt', 'Variables and loops.'),
            ], ['Accept' => 'application/json'])
            ->assertCreated();

        // Enrolled student in Classroom A receives notification
        $this->actingAs($enrolledA, 'sanctum')
            ->getJson('/api/notifications')
            ->assertOk()
            ->assertJsonPath('unread_count', 1)
            ->assertJsonCount(1, 'notifications')
            ->assertJsonPath('notifications.0.type', 'classroom_material_added')
            ->assertJsonPath('notifications.0.classroom_id', $classroomA->id);

        // Students in Classroom B, non-enrolled students, removed students, and teachers receive none
        foreach ([$enrolledB, $outsider, $removed, $teacherA, $teacherB] as $other) {
            $this->actingAs($other, 'sanctum')
                ->getJson('/api/notifications')
                ->assertOk()
                ->assertJsonPath('unread_count', 0)
                ->assertJsonCount(0, 'notifications');
        }
    }

    public function test_teacher_publishes_quiz_notifies_only_enrolled_students_and_draft_does_not(): void
    {
        $teacher = $this->createUser(User::ROLE_TEACHER, 'Teacher');
        $classroomA = $this->createClassroom($teacher, 'Programming Fundamentals');
        $classroomB = $this->createClassroom($teacher, 'Other Class');

        $studentA = $this->createUser(User::ROLE_STUDENT, 'Student A');
        $studentB = $this->createUser(User::ROLE_STUDENT, 'Student B');
        $this->enroll($classroomA, $studentA);
        $this->enroll($classroomB, $studentB);

        $this->actingAs($teacher, 'sanctum');
        $materialId = $this->post("/api/teacher/classrooms/{$classroomA->id}/materials", [
            'title' => 'Week 1',
            'file' => UploadedFile::fake()->createWithContent('w1.txt', 'HTTP is stateless.'),
        ], ['Accept' => 'application/json'])->assertCreated()->json('material.id');

        // Clear initial material notification for clarity
        $this->actingAs($studentA, 'sanctum')->deleteJson('/api/notifications/'.$studentA->notifications()->first()->id)->assertNoContent();

        // Save as draft: no notification yet
        $this->actingAs($teacher, 'sanctum');
        $draftId = $this->postJson('/api/teacher/quizzes', [
            'title' => 'Midterm Draft',
            'classroom_id' => $classroomA->id,
            'classroom_material_id' => $materialId,
            'question_types' => ['true_false'],
            'question_count' => 1,
            'difficulty' => 'easy',
            'allowed_attempts' => 1,
            'due_at' => now()->addDays(3)->toISOString(),
            'publish' => false,
            'questions' => $this->quizQuestions(),
        ])->assertCreated()->json('quiz.id');

        $this->actingAs($studentA, 'sanctum')->getJson('/api/notifications')->assertJsonCount(0, 'notifications');

        // Publish draft: Student A notified, Student B not notified
        $this->actingAs($teacher, 'sanctum')->postJson("/api/teacher/quizzes/{$draftId}/publish")->assertOk();

        $this->actingAs($studentA, 'sanctum')
            ->getJson('/api/notifications')
            ->assertOk()
            ->assertJsonCount(1, 'notifications')
            ->assertJsonPath('notifications.0.type', 'classroom_quiz_published')
            ->assertJsonPath('notifications.0.assignment_id', $draftId);

        $this->actingAs($studentB, 'sanctum')->getJson('/api/notifications')->assertJsonCount(0, 'notifications');
    }

    public function test_material_update_removal_and_removed_student_exclusion(): void
    {
        $teacher = $this->createUser(User::ROLE_TEACHER, 'Teacher');
        $classroom = $this->createClassroom($teacher, 'Data Structures');
        $student = $this->createUser(User::ROLE_STUDENT, 'Enrolled');
        $this->enroll($classroom, $student);

        $this->actingAs($teacher, 'sanctum');
        $materialId = $this->post("/api/teacher/classrooms/{$classroom->id}/materials", [
            'title' => 'Trees Lecture',
            'file' => UploadedFile::fake()->createWithContent('trees.txt', 'Binary trees.'),
        ], ['Accept' => 'application/json'])->assertCreated()->json('material.id');

        // Meaningful update notifies student
        $this->putJson("/api/materials/{$materialId}", [
            'title' => 'Trees & Graphs Lecture',
            'description' => 'Updated notes',
        ])->assertOk();

        $this->actingAs($student, 'sanctum')
            ->getJson('/api/notifications')
            ->assertJsonPath('unread_count', 2);

        // Remove student from classroom
        $this->actingAs($teacher, 'sanctum')
            ->deleteJson("/api/teacher/classrooms/{$classroom->id}/students/{$student->id}")
            ->assertOk();

        // Future removal notification must NOT reach removed student
        $this->deleteJson("/api/materials/{$materialId}")->assertNoContent();
        $this->actingAs($student, 'sanctum')
            ->getJson('/api/notifications')
            ->assertJsonPath('unread_count', 2);

        // Clicking an old classroom notification after removal reports unavailable
        $notifId = $student->notifications()->first()->id;
        $this->getJson("/api/notifications/{$notifId}/open")
            ->assertOk()
            ->assertJsonPath('available', false);
    }

    public function test_teacher_receives_join_and_quiz_completion_notifications_only_for_owned_class(): void
    {
        $teacherA = $this->createUser(User::ROLE_TEACHER, 'Teacher A');
        $teacherB = $this->createUser(User::ROLE_TEACHER, 'Teacher B');
        $classroomA = $this->createClassroom($teacherA, 'Physics 101');
        $student = $this->createUser(User::ROLE_STUDENT, 'Jane Doe');

        // Student joins Classroom A
        $this->actingAs($student, 'sanctum')
            ->postJson('/api/student/classrooms/join', ['join_code' => $classroomA->join_code])
            ->assertCreated();

        $this->actingAs($teacherA, 'sanctum')
            ->getJson('/api/notifications')
            ->assertOk()
            ->assertJsonCount(1, 'notifications')
            ->assertJsonPath('notifications.0.type', 'classroom_student_joined');

        $this->actingAs($teacherB, 'sanctum')
            ->getJson('/api/notifications')
            ->assertOk()
            ->assertJsonCount(0, 'notifications');

        // Teacher A publishes quiz, Student completes it
        $this->actingAs($teacherA, 'sanctum');
        $materialId = $this->post("/api/teacher/classrooms/{$classroomA->id}/materials", [
            'title' => 'Kinematics',
            'file' => UploadedFile::fake()->createWithContent('kin.txt', 'Velocity.'),
        ], ['Accept' => 'application/json'])->assertCreated()->json('material.id');

        $quizId = $this->postJson('/api/teacher/quizzes', [
            'title' => 'Kinematics Quiz',
            'classroom_id' => $classroomA->id,
            'classroom_material_id' => $materialId,
            'question_types' => ['true_false'],
            'question_count' => 1,
            'difficulty' => 'easy',
            'allowed_attempts' => 1,
            'due_at' => now()->addDays(2)->toISOString(),
            'publish' => true,
            'questions' => $this->quizQuestions(),
        ])->assertCreated()->json('quiz.id');

        $this->actingAs($student, 'sanctum');
        $sessionId = $this->postJson("/api/student/assigned-quizzes/{$quizId}/start")->assertCreated()->json('session.id');
        $this->postJson("/api/student/assigned-quizzes/{$quizId}/submit", [
            'session_id' => $sessionId,
            'answers' => ['0' => 'True'],
        ])->assertOk();

        $this->actingAs($teacherA, 'sanctum')
            ->getJson('/api/notifications')
            ->assertJsonPath('unread_count', 2)
            ->assertJsonPath('notifications.0.type', 'classroom_quiz_completed');

        $this->actingAs($teacherB, 'sanctum')
            ->getJson('/api/notifications')
            ->assertJsonPath('unread_count', 0);
    }

    public function test_notification_ownership_read_mark_all_and_delete(): void
    {
        $teacher = $this->createUser(User::ROLE_TEACHER, 'Teacher');
        $classroom = $this->createClassroom($teacher, 'Biology');
        $owner = $this->createUser(User::ROLE_STUDENT, 'Owner');
        $attacker = $this->createUser(User::ROLE_STUDENT, 'Attacker');
        $this->enroll($classroom, $owner);

        $this->actingAs($teacher, 'sanctum');
        $this->post("/api/teacher/classrooms/{$classroom->id}/materials", [
            'title' => 'Cells 1',
            'file' => UploadedFile::fake()->createWithContent('c1.txt', 'Cell wall.'),
        ], ['Accept' => 'application/json'])->assertCreated();
        $this->post("/api/teacher/classrooms/{$classroom->id}/materials", [
            'title' => 'Cells 2',
            'file' => UploadedFile::fake()->createWithContent('c2.txt', 'Nucleus.'),
        ], ['Accept' => 'application/json'])->assertCreated();

        $firstId = $owner->notifications()->latest('created_at')->first()->id;

        // Attacker cannot read, mark as read, open, or delete owner's notification
        $this->actingAs($attacker, 'sanctum');
        $this->postJson("/api/notifications/{$firstId}/read")->assertNotFound();
        $this->getJson("/api/notifications/{$firstId}/open")->assertNotFound();
        $this->deleteJson("/api/notifications/{$firstId}")->assertNotFound();

        // Owner can filter unread, mark single read, mark all read, and delete
        $this->actingAs($owner, 'sanctum');
        $this->getJson('/api/notifications/unread-count')->assertOk()->assertJsonPath('unread_count', 2);
        $this->postJson("/api/notifications/{$firstId}/read")->assertOk()->assertJsonPath('unread_count', 1);
        $this->getJson('/api/notifications?filter=unread')->assertOk()->assertJsonCount(1, 'notifications');
        $this->postJson('/api/notifications/read-all')->assertOk()->assertJsonPath('unread_count', 0);
        $this->deleteJson("/api/notifications/{$firstId}")->assertNoContent();
        $this->getJson('/api/notifications')->assertOk()->assertJsonCount(1, 'notifications');
    }
}
