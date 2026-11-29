<?php

namespace Tests\Feature;

use App\Models\Classroom;
use App\Models\User;
use Tests\TestCase;

class TeacherClassroomTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        if (config('database.default') !== 'sqlite' || config('database.connections.sqlite.database') !== ':memory:') {
            throw new \LogicException('Teacher classroom tests require isolated in-memory SQLite.');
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

    public function test_teacher_can_create_edit_archive_restore_and_delete_classroom(): void
    {
        $teacher = $this->makeUser(User::ROLE_TEACHER);

        $create = $this->actingAs($teacher)->postJson('/api/teacher/classrooms', [
            'name' => 'Physics 101',
            'subject' => 'Physics',
            'section' => 'Grade 11 - A',
            'description' => 'Mechanics and waves',
        ]);

        $create->assertCreated()
            ->assertJsonPath('classroom.name', 'Physics 101')
            ->assertJsonPath('classroom.subject', 'Physics')
            ->assertJsonPath('classroom.status', 'active')
            ->assertJsonPath('classroom.join_code_enabled', true);

        $classroomId = $create->json('classroom.id');
        $joinCode = $create->json('classroom.join_code');
        $this->assertNotEmpty($joinCode);

        $this->actingAs($teacher)->putJson("/api/teacher/classrooms/{$classroomId}", [
            'name' => 'Physics 101 Honors',
            'subject' => 'Physics',
            'section' => 'Grade 11 - Honors',
            'description' => 'Updated description',
        ])->assertOk()->assertJsonPath('classroom.name', 'Physics 101 Honors');

        $this->actingAs($teacher)->postJson("/api/teacher/classrooms/{$classroomId}/archive")
            ->assertOk()
            ->assertJsonPath('classroom.status', 'archived');

        $this->actingAs($teacher)->getJson('/api/teacher/classrooms?status=archived')
            ->assertOk()
            ->assertJsonCount(1, 'classrooms');

        $this->actingAs($teacher)->postJson("/api/teacher/classrooms/{$classroomId}/restore")
            ->assertOk()
            ->assertJsonPath('classroom.status', 'active');

        $this->actingAs($teacher)->deleteJson("/api/teacher/classrooms/{$classroomId}")
            ->assertNoContent();

        $this->assertSoftDeleted('classrooms', ['id' => $classroomId]);
    }

    public function test_teacher_cannot_access_another_teachers_classroom(): void
    {
        $teacherA = $this->makeUser(User::ROLE_TEACHER);
        $teacherB = $this->makeUser(User::ROLE_TEACHER);

        $classroom = Classroom::create([
            'teacher_id' => $teacherA->id,
            'name' => 'Private Class',
            'subject' => 'Math',
            'join_code' => Classroom::generateUniqueJoinCode(),
        ]);

        $this->actingAs($teacherB)->getJson("/api/teacher/classrooms/{$classroom->id}")->assertNotFound();
        $this->actingAs($teacherB)->putJson("/api/teacher/classrooms/{$classroom->id}", ['name' => 'Hack', 'subject' => 'Math'])->assertNotFound();
        $this->actingAs($teacherB)->deleteJson("/api/teacher/classrooms/{$classroom->id}")->assertNotFound();
        $this->actingAs($teacherB)->postJson("/api/teacher/classrooms/{$classroom->id}/archive")->assertNotFound();
        $this->actingAs($teacherB)->postJson("/api/teacher/classrooms/{$classroom->id}/regenerate-code")->assertNotFound();
        $this->actingAs($teacherB)->postJson("/api/teacher/classrooms/{$classroom->id}/disable-code")->assertNotFound();
    }

    public function test_join_code_regeneration_disabling_student_enrollment_and_removal(): void
    {
        $teacher = $this->makeUser(User::ROLE_TEACHER);
        $student = $this->makeUser(User::ROLE_STUDENT);

        $classroom = Classroom::create([
            'teacher_id' => $teacher->id,
            'name' => 'Chemistry 101',
            'subject' => 'Chemistry',
            'join_code' => 'CHEM1234',
            'join_code_enabled' => true,
        ]);

        // Students cannot access teacher endpoints
        $this->actingAs($student)->getJson('/api/teacher/classrooms')->assertForbidden();

        // Disable code rejects enrollment
        $this->actingAs($teacher)->postJson("/api/teacher/classrooms/{$classroom->id}/disable-code")
            ->assertOk()
            ->assertJsonPath('classroom.join_code_enabled', false);

        $this->actingAs($student)->postJson('/api/student/classrooms/join', ['join_code' => 'CHEM1234'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('join_code');

        // Regenerate code enables enrollment with new code
        $regen = $this->actingAs($teacher)->postJson("/api/teacher/classrooms/{$classroom->id}/regenerate-code")
            ->assertOk()
            ->assertJsonPath('classroom.join_code_enabled', true);

        $newCode = $regen->json('classroom.join_code');
        $this->assertNotSame('CHEM1234', $newCode);

        // Student enrolls with new code
        $this->actingAs($student)->postJson('/api/student/classrooms/join', ['join_code' => strtolower($newCode)])
            ->assertCreated()
            ->assertJsonPath('classroom.id', $classroom->id);

        // Duplicate enrollment rejected
        $this->actingAs($student)->postJson('/api/student/classrooms/join', ['join_code' => $newCode])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('join_code');

        // Teacher sees enrolled student
        $this->actingAs($teacher)->getJson("/api/teacher/classrooms/{$classroom->id}/students")
            ->assertOk()
            ->assertJsonCount(1, 'students')
            ->assertJsonPath('students.0.id', $student->id);

        // Teacher removes student
        $this->actingAs($teacher)->deleteJson("/api/teacher/classrooms/{$classroom->id}/students/{$student->id}")
            ->assertOk();

        $this->actingAs($teacher)->getJson("/api/teacher/classrooms/{$classroom->id}/students")
            ->assertOk()
            ->assertJsonCount(0, 'students');
    }
}
