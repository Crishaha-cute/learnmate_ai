<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class TeacherAuthenticationTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        if (config('database.default') !== 'sqlite' || config('database.connections.sqlite.database') !== ':memory:') {
            throw new \LogicException('Teacher authentication tests require isolated in-memory SQLite.');
        }
        $this->artisan('migrate', ['--no-interaction' => true])->assertExitCode(0);
    }

    public function test_teacher_registration_sets_teacher_role_and_establishes_session(): void
    {
        $this->postJson('/register', [
            'name' => 'Prof. Ada Lovelace',
            'email' => 'ada@school.test',
            'password' => 'StrongPass123',
            'password_confirmation' => 'StrongPass123',
            'role' => 'teacher',
        ])
            ->assertCreated()
            ->assertJsonPath('user.email', 'ada@school.test')
            ->assertJsonPath('user.role', 'teacher')
            ->assertJsonMissingPath('user.password');

        $teacher = User::where('email', 'ada@school.test')->firstOrFail();
        $this->assertSame(User::ROLE_TEACHER, $teacher->role);
        $this->assertTrue($teacher->isTeacher());
        $this->assertAuthenticatedAs($teacher);
        $this->getJson('/api/user')->assertOk()->assertJsonPath('role', 'teacher');
    }

    public function test_invalid_role_is_rejected_on_registration(): void
    {
        $this->postJson('/register', [
            'name' => 'Bad Role',
            'email' => 'bad@school.test',
            'password' => 'StrongPass123',
            'password_confirmation' => 'StrongPass123',
            'role' => 'admin',
        ])->assertUnprocessable()->assertJsonValidationErrors('role');

        $this->assertDatabaseCount('users', 0);
    }

    public function test_teacher_portal_login_rejects_student_accounts_and_allows_teachers(): void
    {
        $student = User::factory()->create([
            'email' => 'student@school.test',
            'password' => Hash::make('StrongPass123'),
        ]);
        $student->role = User::ROLE_STUDENT;
        $student->save();

        $this->postJson('/login', [
            'email' => $student->email,
            'password' => 'StrongPass123',
            'role' => 'teacher',
        ])->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->assertGuest();

        $teacher = User::factory()->create([
            'email' => 'teacher@school.test',
            'password' => Hash::make('StrongPass123'),
        ]);
        $teacher->role = User::ROLE_TEACHER;
        $teacher->save();

        $this->postJson('/login', [
            'email' => 'TEACHER@school.test',
            'password' => 'StrongPass123',
            'role' => 'teacher',
            'remember' => true,
        ])
            ->assertOk()
            ->assertJsonPath('user.id', $teacher->id)
            ->assertJsonPath('user.role', 'teacher');
        $this->assertAuthenticatedAs($teacher);
    }

    public function test_teacher_dashboard_requires_teacher_role(): void
    {
        $this->getJson('/api/teacher/dashboard')->assertUnauthorized();

        $student = User::factory()->create();
        $student->role = User::ROLE_STUDENT;
        $student->save();
        $this->actingAs($student)->getJson('/api/teacher/dashboard')->assertForbidden();

        $teacher = User::factory()->create();
        $teacher->role = User::ROLE_TEACHER;
        $teacher->save();
        $this->actingAs($teacher)
            ->getJson('/api/teacher/dashboard')
            ->assertOk()
            ->assertJsonPath('teacher.id', $teacher->id)
            ->assertJsonPath('teacher.role', 'teacher');
    }

    public function test_profile_update_cannot_escalate_student_to_teacher(): void
    {
        $student = User::factory()->create();
        $student->role = User::ROLE_STUDENT;
        $student->save();

        $this->actingAs($student)
            ->patchJson('/api/user', ['name' => 'Updated Name', 'role' => 'teacher'])
            ->assertOk()
            ->assertJsonPath('role', 'student');

        $this->assertSame(User::ROLE_STUDENT, $student->fresh()->role);
    }

    public function test_teacher_logout_invalidates_session(): void
    {
        $teacher = User::factory()->create();
        $teacher->role = User::ROLE_TEACHER;
        $teacher->save();

        $this->actingAs($teacher)->postJson('/logout')->assertNoContent();
        $this->assertGuest('web');
        Auth::forgetGuards();
        $this->getJson('/api/teacher/dashboard')->assertUnauthorized();
    }
}
