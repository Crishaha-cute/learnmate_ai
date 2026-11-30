<?php

namespace Tests\Feature;

use App\Models\Classroom;
use App\Models\ClassroomMaterial;
use App\Models\LearningSession;
use App\Models\User;
use Tests\TestCase;

class StudentClassroomTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        if (config('database.default') !== 'sqlite' || config('database.connections.sqlite.database') !== ':memory:') {
            throw new \LogicException('Student classroom tests require isolated in-memory SQLite.');
        }
        $this->artisan('migrate', ['--no-interaction' => true])->assertExitCode(0);
    }

    private function makeUser(string $role): User
    {
        $user = User::factory()->create();
        $user->role = $role;
        $user->save();

        return $user;
    }

    public function test_student_can_join_view_details_classmates_and_leave_preserving_quiz_history(): void
    {
        $teacher = $this->makeUser(User::ROLE_TEACHER);
        $student1 = $this->makeUser(User::ROLE_STUDENT);
        $student2 = $this->makeUser(User::ROLE_STUDENT);

        $classroom = Classroom::create([
            'teacher_id' => $teacher->id,
            'name' => 'Biology 101',
            'subject' => 'Biology',
            'section' => 'Section A',
            'description' => 'Intro to Biology',
            'join_code' => 'BIO2026A',
            'join_code_enabled' => true,
        ]);

        ClassroomMaterial::create([
            'classroom_id' => $classroom->id,
            'uploaded_by' => $teacher->id,
            'title' => 'Cell Notes',
            'file_path' => 'classroom-materials/1/cell.txt',
            'original_filename' => 'cell.txt',
            'file_type' => 'txt',
            'mime_type' => 'text/plain',
            'file_size' => 100,
            'extracted_text' => 'Cell theory',
            'extraction_status' => 'complete',
        ]);

        // Teacher cannot join as student
        $this->actingAs($teacher)->postJson('/api/student/classrooms/join', ['join_code' => 'BIO2026A'])
            ->assertForbidden();

        // Invalid code rejected
        $this->actingAs($student1)->postJson('/api/student/classrooms/join', ['join_code' => 'WRONGCODE'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('join_code');

        // Student1 joins
        $this->actingAs($student1)->postJson('/api/student/classrooms/join', ['join_code' => 'bio2026a'])
            ->assertCreated()
            ->assertJsonPath('classroom.id', $classroom->id);

        // Duplicate join rejected
        $this->actingAs($student1)->postJson('/api/student/classrooms/join', ['join_code' => 'BIO2026A'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('join_code');

        // Non-enrolled student2 is blocked
        $this->actingAs($student2)->getJson("/api/student/classrooms/{$classroom->id}")->assertForbidden();
        $this->actingAs($student2)->getJson("/api/student/classrooms/{$classroom->id}/classmates")->assertForbidden();

        // Student1 views overview, materials, quizzes, and classmates (without email)
        $this->actingAs($student1)->getJson("/api/student/classrooms/{$classroom->id}")
            ->assertOk()
            ->assertJsonPath('classroom.name', 'Biology 101')
            ->assertJsonPath('classroom.materials_count', 1);

        $this->actingAs($student1)->getJson("/api/student/classrooms/{$classroom->id}/materials")
            ->assertOk()
            ->assertJsonCount(1, 'materials');

        $this->actingAs($student1)->getJson("/api/student/classrooms/{$classroom->id}/classmates")
            ->assertOk()
            ->assertJsonCount(1, 'classmates')
            ->assertJsonMissingPath('classmates.0.email');

        // Record a quiz session for student1
        $session = $student1->learningSessions()->create([
            'activity_type' => 'generated_quiz',
            'source_type' => 'generated_quiz',
            'source_id' => '00000000-0000-0000-0000-000000000001',
            'activity_date' => now()->toDateString(),
            'title' => 'Sample Quiz',
            'started_at' => now(),
            'completed_at' => now(),
            'progress' => ['answers' => []],
            'result' => ['score' => 1, 'total' => 1, 'questions' => []],
        ]);

        // Student1 leaves classroom
        $this->actingAs($student1)->deleteJson("/api/student/classrooms/{$classroom->id}/leave")
            ->assertOk();

        // Access revoked after leaving
        $this->actingAs($student1)->getJson("/api/student/classrooms/{$classroom->id}")->assertForbidden();
        $this->actingAs($student1)->getJson("/api/student/classrooms/{$classroom->id}/materials")->assertForbidden();

        // Historical quiz session preserved
        $this->assertDatabaseHas('learning_sessions', ['id' => $session->id]);
    }
}
