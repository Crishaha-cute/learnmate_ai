<?php

namespace Tests\Feature;

use App\Models\Classroom;
use App\Models\ClassroomEnrollment;
use App\Models\ClassroomMaterial;
use App\Models\User;
use App\Services\Gemini;
use Mockery;
use Tests\TestCase;

class TeacherAssignedQuizTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        if (config('database.default') !== 'sqlite' || config('database.connections.sqlite.database') !== ':memory:') {
            throw new \LogicException('Teacher assigned quiz tests require isolated in-memory SQLite.');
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

    public function test_teacher_generates_publishes_and_student_completes_assigned_quiz(): void
    {
        $teacher = $this->makeUser(User::ROLE_TEACHER);
        $enrolledStudent = $this->makeUser(User::ROLE_STUDENT);
        $outsiderStudent = $this->makeUser(User::ROLE_STUDENT);

        $classroom = Classroom::create([
            'teacher_id' => $teacher->id,
            'name' => 'Biology 101',
            'subject' => 'Biology',
            'join_code' => Classroom::generateUniqueJoinCode(),
        ]);
        ClassroomEnrollment::create([
            'classroom_id' => $classroom->id,
            'student_id' => $enrolledStudent->id,
            'status' => 'active',
        ]);

        $material = ClassroomMaterial::create([
            'classroom_id' => $classroom->id,
            'uploaded_by' => $teacher->id,
            'title' => 'Cell Structure',
            'file_path' => 'classroom-materials/1/cell.txt',
            'original_filename' => 'cell.txt',
            'file_type' => 'txt',
            'mime_type' => 'text/plain',
            'file_size' => 120,
            'extracted_text' => 'Mitochondria produces ATP. Plants have chloroplasts and cell walls.',
            'extraction_status' => 'complete',
        ]);

        $mockQuestions = [
            [
                'type' => 'multiple_choice',
                'prompt' => 'Which organelle produces ATP?',
                'options' => ['Mitochondria', 'Ribosome', 'Golgi', 'Lysosome'],
                'answers' => ['Mitochondria'],
                'explanation' => 'Mitochondria generates ATP.',
            ],
            [
                'type' => 'true_false',
                'prompt' => 'Plants have cell walls.',
                'options' => ['True', 'False'],
                'answers' => ['True'],
                'explanation' => 'Plant cells have cell walls.',
            ],
        ];

        $gemini = Mockery::mock(Gemini::class);
        $gemini->shouldReceive('generate')->once()->andReturn(['questions' => $mockQuestions]);
        $this->app->instance(Gemini::class, $gemini);

        $generated = $this->actingAs($teacher)->postJson('/api/teacher/quizzes/generate', [
            'classroom_id' => $classroom->id,
            'classroom_material_id' => $material->id,
            'question_types' => ['multiple_choice', 'true_false'],
            'question_count' => 2,
            'difficulty' => 'easy',
        ])->assertOk()->assertJsonCount(2, 'questions');

        $created = $this->actingAs($teacher)->postJson('/api/teacher/quizzes', [
            'title' => 'Cell Quiz 1',
            'classroom_id' => $classroom->id,
            'classroom_material_id' => $material->id,
            'question_types' => ['multiple_choice', 'true_false'],
            'question_count' => 2,
            'difficulty' => 'easy',
            'allowed_attempts' => 1,
            'due_at' => now()->addDays(3)->toISOString(),
            'publish' => true,
            'questions' => $generated->json('questions'),
        ])->assertCreated()->assertJsonPath('quiz.status', 'active');

        $assignmentId = $created->json('quiz.id');

        // Outsider student cannot access
        $this->actingAs($outsiderStudent)->getJson('/api/student/assigned-quizzes')->assertOk()->assertJsonCount(0, 'quizzes');
        $this->actingAs($outsiderStudent)->postJson("/api/student/assigned-quizzes/{$assignmentId}/start")->assertForbidden();

        // Enrolled student sees quiz and starts without receiving answer keys
        $this->actingAs($enrolledStudent)->getJson('/api/student/assigned-quizzes')
            ->assertOk()
            ->assertJsonCount(1, 'quizzes')
            ->assertJsonPath('quizzes.0.student_status', 'available');

        $started = $this->actingAs($enrolledStudent)->postJson("/api/student/assigned-quizzes/{$assignmentId}/start")
            ->assertCreated()
            ->assertJsonMissingPath('session.questions.0.answers')
            ->assertJsonMissingPath('session.questions.0.explanation');

        $sessionId = $started->json('session.id');

        // Submit answers
        $this->actingAs($enrolledStudent)->postJson("/api/student/assigned-quizzes/{$assignmentId}/submit", [
            'session_id' => $sessionId,
            'answers' => ['0' => 'Mitochondria', '1' => 'True'],
        ])->assertOk()
            ->assertJsonPath('session.result.score', 2)
            ->assertJsonPath('session.result.total', 2);

        // Attempt limit enforced
        $this->actingAs($enrolledStudent)->postJson("/api/student/assigned-quizzes/{$assignmentId}/start")
            ->assertUnprocessable();

        // Teacher cannot edit questions after submission
        $this->actingAs($teacher)->putJson("/api/teacher/quizzes/{$assignmentId}", [
            'title' => 'Cell Quiz 1',
            'allowed_attempts' => 1,
            'due_at' => now()->addDays(4)->toISOString(),
            'questions' => $mockQuestions,
        ])->assertUnprocessable()->assertJsonValidationErrors('questions');

        // Teacher performance reflects the submission
        $this->actingAs($teacher)->getJson("/api/teacher/quizzes/{$assignmentId}")
            ->assertOk()
            ->assertJsonPath('performance.students_completed', 1)
            ->assertJsonPath('performance.average_score', 100);
    }
}
