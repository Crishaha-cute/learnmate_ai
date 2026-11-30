<?php

namespace Tests\Feature;

use App\Models\Assignment;
use App\Models\Classroom;
use App\Models\ClassroomEnrollment;
use App\Models\ClassroomMaterial;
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

    public function test_enrolled_student_can_view_classroom_leaderboard_with_ranking_rules(): void
    {
        $teacher = $this->makeUser(User::ROLE_TEACHER);
        $alice = $this->makeUser(User::ROLE_STUDENT);
        $bob = $this->makeUser(User::ROLE_STUDENT);
        $carol = $this->makeUser(User::ROLE_STUDENT);
        $outsider = $this->makeUser(User::ROLE_STUDENT);

        $classroom = Classroom::create([
            'teacher_id' => $teacher->id,
            'name' => 'Physics 101',
            'subject' => 'Physics',
            'join_code' => 'PHY2026A',
            'join_code_enabled' => true,
        ]);

        foreach ([$alice, $bob, $carol] as $student) {
            ClassroomEnrollment::create([
                'classroom_id' => $classroom->id,
                'student_id' => $student->id,
                'status' => 'active',
                'enrolled_at' => now(),
            ]);
        }

        $material = ClassroomMaterial::create([
            'classroom_id' => $classroom->id,
            'uploaded_by' => $teacher->id,
            'title' => 'Kinematics',
            'file_path' => 'classroom-materials/1/kinematics.txt',
            'original_filename' => 'kinematics.txt',
            'file_type' => 'txt',
            'mime_type' => 'text/plain',
            'file_size' => 100,
            'extracted_text' => 'Velocity and acceleration',
            'extraction_status' => 'complete',
        ]);

        $quiz = $teacher->generatedQuizzes()->create([
            'classroom_id' => $classroom->id,
            'classroom_material_id' => $material->id,
            'title' => 'Motion Quiz',
            'formats' => ['multiple_choice', 'true_false'],
            'question_count' => 2,
            'difficulty' => 'easy',
            'questions' => [
                ['prompt' => 'Q1', 'type' => 'multiple_choice', 'options' => ['A', 'B'], 'answer' => 'A'],
                ['prompt' => 'Q2', 'type' => 'true_false', 'options' => ['True', 'False'], 'answer' => 'True'],
            ],
        ]);

        $assignment = Assignment::create([
            'classroom_id' => $classroom->id,
            'teacher_id' => $teacher->id,
            'classroom_material_id' => $material->id,
            'generated_quiz_id' => $quiz->id,
            'title' => 'Motion Quiz',
            'question_types' => ['multiple_choice', 'true_false'],
            'question_count' => 2,
            'difficulty' => 'easy',
            'allowed_attempts' => 2,
            'due_at' => now()->addDays(3),
            'status' => 'active',
            'published_at' => now(),
        ]);

        // Alice: 2/2 correct (rank 1) + older attempt 1/2 (must not inflate completed_count or lower average_score)
        $alice->learningSessions()->create([
            'assignment_id' => $assignment->id,
            'activity_type' => 'generated_quiz',
            'source_type' => 'assigned_quiz_1',
            'source_id' => (string) $quiz->id,
            'activity_date' => now()->toDateString(),
            'title' => 'Motion Quiz',
            'started_at' => now()->subMinutes(20),
            'completed_at' => now()->subMinutes(15),
            'progress' => ['answers' => ['A', 'False']],
            'result' => [
                'score' => 1,
                'total' => 2,
                'questions' => [
                    ['answer' => 'A', 'correct' => true],
                    ['answer' => 'False', 'correct' => false],
                ],
            ],
        ]);
        $alice->learningSessions()->create([
            'assignment_id' => $assignment->id,
            'activity_type' => 'generated_quiz',
            'source_type' => 'assigned_quiz_2',
            'source_id' => (string) $quiz->id,
            'activity_date' => now()->toDateString(),
            'title' => 'Motion Quiz',
            'started_at' => now()->subMinutes(10),
            'completed_at' => now()->subMinutes(5),
            'progress' => ['answers' => ['A', 'True']],
            'result' => [
                'score' => 2,
                'total' => 2,
                'questions' => [
                    ['answer' => 'A', 'correct' => true],
                    ['answer' => 'True', 'correct' => true],
                ],
            ],
        ]);

        // Bob: 1/2 correct (rank 2)
        $bob->learningSessions()->create([
            'assignment_id' => $assignment->id,
            'activity_type' => 'generated_quiz',
            'source_type' => 'assigned_quiz_1',
            'source_id' => (string) $quiz->id,
            'activity_date' => now()->toDateString(),
            'title' => 'Motion Quiz',
            'started_at' => now()->subMinutes(8),
            'completed_at' => now()->subMinutes(4),
            'progress' => ['answers' => ['A', 'False']],
            'result' => [
                'score' => 1,
                'total' => 2,
                'questions' => [
                    ['answer' => 'A', 'correct' => true],
                    ['answer' => 'False', 'correct' => false],
                ],
            ],
        ]);

        // Outsider cannot view leaderboard
        $this->actingAs($outsider)
            ->getJson("/api/student/classrooms/{$classroom->id}/leaderboard")
            ->assertForbidden();

        // Bob views leaderboard: Alice #1, Bob #2 (is_self=true), Carol rank=null
        $response = $this->actingAs($bob)
            ->getJson("/api/student/classrooms/{$classroom->id}/leaderboard")
            ->assertOk()
            ->assertJsonCount(3, 'leaderboard')
            ->assertJsonMissingPath('leaderboard.0.email');

        $rows = $response->json('leaderboard');
        $this->assertSame($alice->id, $rows[0]['id']);
        $this->assertSame(1, $rows[0]['rank']);
        $this->assertFalse($rows[0]['is_self']);
        $this->assertSame(1, $rows[0]['completed_count']);
        $this->assertSame(2, $rows[0]['total_correct_answers']);
        $this->assertSame(100, (int) $rows[0]['accuracy_rate']);
        $this->assertSame(100, (int) $rows[0]['average_score']);

        $this->assertSame($bob->id, $rows[1]['id']);
        $this->assertSame(2, $rows[1]['rank']);
        $this->assertTrue($rows[1]['is_self']);
        $this->assertSame(1, $rows[1]['total_correct_answers']);
        $this->assertSame(50, (int) $rows[1]['accuracy_rate']);

        $this->assertSame($carol->id, $rows[2]['id']);
        $this->assertNull($rows[2]['rank']);
        $this->assertSame(0, $rows[2]['completed_count']);
    }
}
