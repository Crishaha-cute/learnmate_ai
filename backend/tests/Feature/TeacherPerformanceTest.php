<?php

namespace Tests\Feature;

use App\Models\Classroom;
use App\Models\ClassroomEnrollment;
use App\Models\ClassroomMaterial;
use App\Models\GeneratedQuiz;
use App\Models\LearningSession;
use App\Models\User;
use Tests\TestCase;

class TeacherPerformanceTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        if (config('database.default') !== 'sqlite' || config('database.connections.sqlite.database') !== ':memory:') {
            throw new \LogicException('Teacher performance tests require isolated in-memory SQLite.');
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

    public function test_teacher_performance_overview_aggregates_attempts_scores_and_isolates_teachers(): void
    {
        $teacherA = $this->makeUser(User::ROLE_TEACHER);
        $teacherB = $this->makeUser(User::ROLE_TEACHER);
        $student1 = $this->makeUser(User::ROLE_STUDENT);
        $student2 = $this->makeUser(User::ROLE_STUDENT);

        $classA = Classroom::create([
            'teacher_id' => $teacherA->id,
            'name' => 'Biology 101',
            'subject' => 'Biology',
            'join_code' => Classroom::generateUniqueJoinCode(),
        ]);
        $classB = Classroom::create([
            'teacher_id' => $teacherB->id,
            'name' => 'History 101',
            'subject' => 'History',
            'join_code' => Classroom::generateUniqueJoinCode(),
        ]);

        ClassroomEnrollment::create(['classroom_id' => $classA->id, 'student_id' => $student1->id, 'status' => 'active']);
        ClassroomEnrollment::create(['classroom_id' => $classA->id, 'student_id' => $student2->id, 'status' => 'active']);

        $materialA = ClassroomMaterial::create([
            'classroom_id' => $classA->id,
            'uploaded_by' => $teacherA->id,
            'title' => 'Cell Organelles',
            'file_path' => 'classroom-materials/1/cell.txt',
            'original_filename' => 'cell.txt',
            'file_type' => 'txt',
            'mime_type' => 'text/plain',
            'file_size' => 120,
            'extracted_text' => 'Mitochondria produces ATP.',
            'extraction_status' => 'complete',
        ]);

        $materialB = ClassroomMaterial::create([
            'classroom_id' => $classB->id,
            'uploaded_by' => $teacherB->id,
            'title' => 'World War I',
            'file_path' => 'classroom-materials/2/ww1.txt',
            'original_filename' => 'ww1.txt',
            'file_type' => 'txt',
            'mime_type' => 'text/plain',
            'file_size' => 120,
            'extracted_text' => '1914.',
            'extraction_status' => 'complete',
        ]);

        $quizA = $student1->generatedQuizzes()->create([
            'classroom_id' => $classA->id,
            'classroom_material_id' => $materialA->id,
            'title' => 'Cell Organelles',
            'difficulty' => 'medium',
            'formats' => ['multiple_choice'],
            'questions' => [
                ['type' => 'multiple_choice', 'prompt' => 'What makes ATP?', 'options' => ['Mitochondria', 'Ribosome', 'Nucleus', 'Golgi'], 'answers' => ['Mitochondria'], 'explanation' => 'Powerhouse'],
                ['type' => 'multiple_choice', 'prompt' => 'What makes proteins?', 'options' => ['Ribosome', 'Lysosome', 'Vacuole', 'Cilium'], 'answers' => ['Ribosome'], 'explanation' => 'Protein synthesis'],
                ['type' => 'multiple_choice', 'prompt' => 'Control center?', 'options' => ['Nucleus', 'Lysosome', 'Vacuole', 'Cilium'], 'answers' => ['Nucleus'], 'explanation' => 'Holds DNA'],
            ],
        ]);

        // Completed attempt (1 correct, 1 incorrect, 1 unanswered -> accuracy = 1/2 = 50%, score = 1/3 = 33.3%)
        $student1->learningSessions()->create([
            'activity_type' => 'generated_quiz',
            'source_type' => 'generated_quiz',
            'source_id' => $quizA->id,
            'activity_date' => now()->toDateString(),
            'title' => 'Cell Organelles',
            'started_at' => now()->subMinutes(10),
            'completed_at' => now(),
            'progress' => ['answers' => ['0' => 'Mitochondria', '1' => 'Lysosome'], 'position' => 1],
            'result' => [
                'score' => 1,
                'total' => 3,
                'questions' => [
                    ['correct' => true, 'answer' => 'Mitochondria', 'expected' => ['Mitochondria'], 'explanation' => 'Powerhouse'],
                    ['correct' => false, 'answer' => 'Lysosome', 'expected' => ['Ribosome'], 'explanation' => 'Protein synthesis'],
                    ['correct' => false, 'answer' => '', 'expected' => ['Nucleus'], 'explanation' => 'Holds DNA'],
                ],
            ],
        ]);

        // Incomplete attempt
        $student1->learningSessions()->create([
            'activity_type' => 'generated_quiz',
            'source_type' => 'assigned_quiz_2',
            'source_id' => $quizA->id,
            'activity_date' => now()->toDateString(),
            'title' => 'Cell Organelles',
            'started_at' => now()->subMinutes(5),
            'completed_at' => null,
            'progress' => ['answers' => [], 'position' => 0],
        ]);

        // Students cannot access teacher analytics
        $this->actingAs($student1)->getJson('/api/teacher/performance/overview')->assertForbidden();

        // Teacher B cannot access Teacher A's classroom or material performance
        $this->actingAs($teacherB)->getJson("/api/teacher/classrooms/{$classA->id}/performance")->assertNotFound();
        $this->actingAs($teacherB)->getJson("/api/teacher/materials/{$materialA->id}/performance")->assertForbidden();
        $this->actingAs($teacherB)->getJson("/api/teacher/students/{$student1->id}/performance")->assertNotFound();

        // Teacher A sees accurate metrics (unanswered question NOT counted as incorrect!)
        $this->actingAs($teacherA)
            ->getJson('/api/teacher/performance/overview')
            ->assertOk()
            ->assertJsonPath('summary.students_attempted', 1)
            ->assertJsonPath('summary.total_attempts', 2)
            ->assertJsonPath('summary.completed_attempts', 1)
            ->assertJsonPath('summary.average_score', 33.3)
            ->assertJsonPath('summary.completion_rate', 50)
            ->assertJsonPath('summary.highest_score', 33.3)
            ->assertJsonPath('summary.lowest_score', 33.3)
            ->assertJsonPath('summary.not_attempted_count', 1)
            ->assertJsonPath('answer_breakdown.correct', 1)
            ->assertJsonPath('answer_breakdown.incorrect', 1)
            ->assertJsonPath('answer_breakdown.answered', 2)
            ->assertJsonPath('answer_breakdown.accuracy_rate', 50)
            ->assertJsonPath('leaderboard.0.total_correct_answers', 1)
            ->assertJsonPath('missed_topics.0.prompt', 'What makes proteins?');

        // Material & student detail endpoints
        $this->actingAs($teacherA)
            ->getJson("/api/teacher/materials/{$materialA->id}/performance")
            ->assertOk()
            ->assertJsonPath('summary.average_score', 33.3)
            ->assertJsonCount(2, 'attempts');

        $this->actingAs($teacherA)
            ->getJson("/api/teacher/students/{$student1->id}/performance")
            ->assertOk()
            ->assertJsonPath('summary.average_score', 33.3)
            ->assertJsonPath('answer_breakdown.correct', 1)
            ->assertJsonPath('answer_breakdown.incorrect', 1)
            ->assertJsonPath('answer_breakdown.accuracy_rate', 50)
            ->assertJsonCount(2, 'history')
            ->assertJsonCount(2, 'topics_to_improve');
    }

    public function test_question_type_filter_and_classroom_leaderboard_ranking_rules(): void
    {
        $teacher = $this->makeUser(User::ROLE_TEACHER);
        $studentHighCorrect = $this->makeUser(User::ROLE_STUDENT);
        $studentHighAccuracy = $this->makeUser(User::ROLE_STUDENT);
        $studentNoAttempts = $this->makeUser(User::ROLE_STUDENT);

        $classroom = Classroom::create([
            'teacher_id' => $teacher->id,
            'name' => 'Physics 101',
            'subject' => 'Physics',
            'join_code' => Classroom::generateUniqueJoinCode(),
        ]);

        ClassroomEnrollment::create(['classroom_id' => $classroom->id, 'student_id' => $studentHighCorrect->id, 'status' => 'active']);
        ClassroomEnrollment::create(['classroom_id' => $classroom->id, 'student_id' => $studentHighAccuracy->id, 'status' => 'active']);
        ClassroomEnrollment::create(['classroom_id' => $classroom->id, 'student_id' => $studentNoAttempts->id, 'status' => 'active']);

        $material = ClassroomMaterial::create([
            'classroom_id' => $classroom->id,
            'uploaded_by' => $teacher->id,
            'title' => 'Forces',
            'file_path' => 'classroom-materials/1/forces.txt',
            'original_filename' => 'forces.txt',
            'file_type' => 'txt',
            'mime_type' => 'text/plain',
            'file_size' => 100,
            'extracted_text' => 'F = ma',
            'extraction_status' => 'complete',
        ]);

        $quiz = $teacher->generatedQuizzes()->create([
            'classroom_id' => $classroom->id,
            'classroom_material_id' => $material->id,
            'title' => 'Forces Quiz',
            'difficulty' => 'medium',
            'formats' => ['multiple_choice', 'true_false'],
            'questions' => [
                ['type' => 'multiple_choice', 'prompt' => 'Q1', 'options' => ['A', 'B', 'C', 'D'], 'answers' => ['A'], 'explanation' => 'E1'],
                ['type' => 'multiple_choice', 'prompt' => 'Q2', 'options' => ['A', 'B', 'C', 'D'], 'answers' => ['B'], 'explanation' => 'E2'],
                ['type' => 'multiple_choice', 'prompt' => 'Q3', 'options' => ['A', 'B', 'C', 'D'], 'answers' => ['C'], 'explanation' => 'E3'],
                ['type' => 'true_false', 'prompt' => 'Q4', 'options' => ['True', 'False'], 'answers' => ['True'], 'explanation' => 'E4'],
                ['type' => 'true_false', 'prompt' => 'Q5', 'options' => ['True', 'False'], 'answers' => ['False'], 'explanation' => 'E5'],
            ],
        ]);

        // Student 1: 4 correct out of 5 (80% accuracy) + duplicate attempt with 2 correct (must not inflate!)
        $studentHighCorrect->learningSessions()->create([
            'activity_type' => 'generated_quiz',
            'source_type' => 'assigned_quiz_1',
            'source_id' => $quiz->id,
            'activity_date' => now()->toDateString(),
            'title' => 'Forces Quiz',
            'started_at' => now()->subMinutes(10),
            'completed_at' => now(),
            'progress' => ['answers' => []],
            'result' => [
                'score' => 4,
                'total' => 5,
                'questions' => [
                    ['correct' => true, 'answer' => 'A', 'expected' => ['A'], 'explanation' => ''],
                    ['correct' => true, 'answer' => 'B', 'expected' => ['B'], 'explanation' => ''],
                    ['correct' => true, 'answer' => 'C', 'expected' => ['C'], 'explanation' => ''],
                    ['correct' => true, 'answer' => 'True', 'expected' => ['True'], 'explanation' => ''],
                    ['correct' => false, 'answer' => 'True', 'expected' => ['False'], 'explanation' => ''],
                ],
            ],
        ]);
        $studentHighCorrect->learningSessions()->create([
            'activity_type' => 'generated_quiz',
            'source_type' => 'assigned_quiz_2',
            'source_id' => $quiz->id,
            'activity_date' => now()->toDateString(),
            'title' => 'Forces Quiz',
            'started_at' => now()->subMinutes(20),
            'completed_at' => now()->subMinutes(15),
            'progress' => ['answers' => []],
            'result' => [
                'score' => 2,
                'total' => 5,
                'questions' => [
                    ['correct' => true, 'answer' => 'A', 'expected' => ['A'], 'explanation' => ''],
                    ['correct' => true, 'answer' => 'B', 'expected' => ['B'], 'explanation' => ''],
                    ['correct' => false, 'answer' => 'A', 'expected' => ['C'], 'explanation' => ''],
                    ['correct' => false, 'answer' => 'False', 'expected' => ['True'], 'explanation' => ''],
                    ['correct' => false, 'answer' => 'True', 'expected' => ['False'], 'explanation' => ''],
                ],
            ],
        ]);

        // Student 2: 2 correct out of 2 answered (100% accuracy, 3 unanswered) -> lower total correct than Student 1!
        $studentHighAccuracy->learningSessions()->create([
            'activity_type' => 'generated_quiz',
            'source_type' => 'assigned_quiz_1',
            'source_id' => $quiz->id,
            'activity_date' => now()->toDateString(),
            'title' => 'Forces Quiz',
            'started_at' => now()->subMinutes(10),
            'completed_at' => now(),
            'progress' => ['answers' => []],
            'result' => [
                'score' => 2,
                'total' => 5,
                'questions' => [
                    ['correct' => true, 'answer' => 'A', 'expected' => ['A'], 'explanation' => ''],
                    ['correct' => true, 'answer' => 'B', 'expected' => ['B'], 'explanation' => ''],
                    ['correct' => false, 'answer' => '', 'expected' => ['C'], 'explanation' => ''],
                    ['correct' => false, 'answer' => '', 'expected' => ['True'], 'explanation' => ''],
                    ['correct' => false, 'answer' => '', 'expected' => ['False'], 'explanation' => ''],
                ],
            ],
        ]);

        // Verify leaderboard ranks Student 1 (#1, 4 correct) above Student 2 (#2, 2 correct), and Student 3 has rank null
        $this->actingAs($teacher)
            ->getJson("/api/teacher/classrooms/{$classroom->id}/performance")
            ->assertOk()
            ->assertJsonCount(3, 'leaderboard')
            ->assertJsonPath('leaderboard.0.id', $studentHighCorrect->id)
            ->assertJsonPath('leaderboard.0.rank', 1)
            ->assertJsonPath('leaderboard.0.total_correct_answers', 4)
            ->assertJsonPath('leaderboard.1.id', $studentHighAccuracy->id)
            ->assertJsonPath('leaderboard.1.rank', 2)
            ->assertJsonPath('leaderboard.1.total_correct_answers', 2)
            ->assertJsonPath('leaderboard.1.accuracy_rate', 100)
            ->assertJsonPath('leaderboard.2.id', $studentNoAttempts->id)
            ->assertJsonPath('leaderboard.2.rank', null);

        // Verify combined student_id + material_id + question_type=true_false filter
        $this->actingAs($teacher)
            ->getJson("/api/teacher/classrooms/{$classroom->id}/performance?student_id={$studentHighCorrect->id}&material_id={$material->id}&question_type=true_false")
            ->assertOk()
            ->assertJsonPath('answer_breakdown.correct', 1)
            ->assertJsonPath('answer_breakdown.incorrect', 3);
    }
}
