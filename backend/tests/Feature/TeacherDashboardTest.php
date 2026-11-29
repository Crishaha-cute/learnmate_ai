<?php

namespace Tests\Feature;

use App\Models\Assignment;
use App\Models\AssignmentSubmission;
use App\Models\Classroom;
use App\Models\ClassroomEnrollment;
use App\Models\StudyMaterial;
use App\Models\User;
use Tests\TestCase;

class TeacherDashboardTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        if (config('database.default') !== 'sqlite' || config('database.connections.sqlite.database') !== ':memory:') {
            throw new \LogicException('Teacher dashboard tests require isolated in-memory SQLite.');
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

    public function test_empty_teacher_dashboard_returns_zero_stats_and_empty_sections(): void
    {
        $teacher = $this->makeUser(User::ROLE_TEACHER);

        $this->actingAs($teacher)
            ->getJson('/api/teacher/dashboard')
            ->assertOk()
            ->assertJsonPath('stats.total_classrooms', 0)
            ->assertJsonPath('stats.total_students', 0)
            ->assertJsonPath('stats.active_assignments', 0)
            ->assertJsonPath('stats.pending_submissions', 0)
            ->assertJsonCount(0, 'classrooms')
            ->assertJsonCount(0, 'upcoming_deadlines')
            ->assertJsonCount(0, 'recent_activity');
    }

    public function test_dashboard_aggregates_unique_students_and_isolates_by_teacher(): void
    {
        $teacherA = $this->makeUser(User::ROLE_TEACHER);
        $teacherB = $this->makeUser(User::ROLE_TEACHER);
        $student1 = $this->makeUser(User::ROLE_STUDENT);
        $student2 = $this->makeUser(User::ROLE_STUDENT);

        $classA1 = Classroom::create([
            'teacher_id' => $teacherA->id,
            'name' => 'Biology 101',
            'subject' => 'Biology',
            'section' => 'Section A',
            'join_code' => 'BIO101A',
        ]);
        $classA2 = Classroom::create([
            'teacher_id' => $teacherA->id,
            'name' => 'Chemistry 101',
            'subject' => 'Chemistry',
            'section' => 'Section B',
            'join_code' => 'CHM101B',
        ]);
        Classroom::create([
            'teacher_id' => $teacherA->id,
            'name' => 'Archived Class',
            'join_code' => 'ARCH001',
            'archived_at' => now(),
        ]);
        $classB = Classroom::create([
            'teacher_id' => $teacherB->id,
            'name' => 'Other Teacher Class',
            'join_code' => 'OTHER1',
        ]);

        // Student 1 enrolled in two of Teacher A's classrooms should count once in total_students.
        ClassroomEnrollment::create(['classroom_id' => $classA1->id, 'student_id' => $student1->id, 'status' => 'active']);
        ClassroomEnrollment::create(['classroom_id' => $classA2->id, 'student_id' => $student1->id, 'status' => 'active']);
        ClassroomEnrollment::create(['classroom_id' => $classA1->id, 'student_id' => $student2->id, 'status' => 'active']);
        ClassroomEnrollment::create(['classroom_id' => $classB->id, 'student_id' => $student2->id, 'status' => 'active']);

        $overdueAssignment = Assignment::create([
            'classroom_id' => $classA1->id,
            'teacher_id' => $teacherA->id,
            'title' => 'Cell Lab Report',
            'type' => 'assignment',
            'status' => 'active',
            'due_at' => now()->subDay(),
        ]);
        $upcomingAssignment = Assignment::create([
            'classroom_id' => $classA2->id,
            'teacher_id' => $teacherA->id,
            'title' => 'Periodic Table Quiz',
            'type' => 'assessment',
            'status' => 'active',
            'due_at' => now()->addDays(2),
        ]);
        $otherAssignment = Assignment::create([
            'classroom_id' => $classB->id,
            'teacher_id' => $teacherB->id,
            'title' => 'Other Teacher Assignment',
            'type' => 'assignment',
            'status' => 'active',
            'due_at' => now()->addDay(),
        ]);

        AssignmentSubmission::create(['assignment_id' => $overdueAssignment->id, 'student_id' => $student1->id, 'status' => 'pending']);
        AssignmentSubmission::create(['assignment_id' => $upcomingAssignment->id, 'student_id' => $student1->id, 'status' => 'reviewed']);
        AssignmentSubmission::create(['assignment_id' => $otherAssignment->id, 'student_id' => $student2->id, 'status' => 'pending']);

        StudyMaterial::create([
            'user_id' => $teacherA->id,
            'title' => 'Mitosis Study Guide',
            'type' => 'note',
            'content' => 'Notes',
        ]);

        $response = $this->actingAs($teacherA)
            ->getJson('/api/teacher/dashboard')
            ->assertOk()
            ->assertJsonPath('stats.total_classrooms', 2)
            ->assertJsonPath('stats.total_students', 2)
            ->assertJsonPath('stats.active_assignments', 2)
            ->assertJsonPath('stats.pending_submissions', 1)
            ->assertJsonCount(2, 'classrooms')
            ->assertJsonCount(2, 'upcoming_deadlines')
            ->assertJsonPath('upcoming_deadlines.0.title', 'Cell Lab Report')
            ->assertJsonPath('upcoming_deadlines.0.is_overdue', true)
            ->assertJsonPath('upcoming_deadlines.1.title', 'Periodic Table Quiz')
            ->assertJsonPath('upcoming_deadlines.1.is_due_soon', true);

        $activityDescriptions = collect($response->json('recent_activity'))->pluck('description')->implode(' | ');
        $this->assertStringNotContainsString('Other Teacher', $activityDescriptions);
    }
}
