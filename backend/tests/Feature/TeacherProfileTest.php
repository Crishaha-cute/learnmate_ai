<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class TeacherProfileTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        if (config('database.default') !== 'sqlite' || config('database.connections.sqlite.database') !== ':memory:') {
            throw new \LogicException('Teacher profile tests require isolated in-memory SQLite.');
        }
        $this->artisan('migrate', ['--no-interaction' => true])->assertExitCode(0);
    }

    private function makeTeacher(array $overrides = []): User
    {
        $teacher = User::factory()->create($overrides);
        $teacher->role = User::ROLE_TEACHER;
        $teacher->save();

        return $teacher;
    }

    public function test_guests_and_students_cannot_access_teacher_profile_endpoints(): void
    {
        $this->getJson('/api/teacher/profile')->assertUnauthorized();
        $this->putJson('/api/teacher/profile', ['name' => 'Test'])->assertUnauthorized();
        $this->postJson('/api/teacher/profile/avatar')->assertUnauthorized();
        $this->deleteJson('/api/teacher/profile/avatar')->assertUnauthorized();
        $this->putJson('/api/teacher/profile/email', ['email' => 'a@b.test'])->assertUnauthorized();
        $this->putJson('/api/teacher/profile/password', ['password' => 'StrongPass123'])->assertUnauthorized();

        $student = User::factory()->create();
        $student->role = User::ROLE_STUDENT;
        $student->save();

        $this->actingAs($student)->getJson('/api/teacher/profile')->assertForbidden();
        $this->actingAs($student)->putJson('/api/teacher/profile', ['name' => 'Test'])->assertForbidden();
        $this->actingAs($student)->postJson('/api/teacher/profile/avatar')->assertForbidden();
        $this->actingAs($student)->putJson('/api/teacher/profile/email', ['email' => 'a@b.test'])->assertForbidden();
        $this->actingAs($student)->putJson('/api/teacher/profile/password', ['password' => 'StrongPass123'])->assertForbidden();
    }

    public function test_teacher_can_view_and_update_profile_without_modifying_role(): void
    {
        $teacher = $this->makeTeacher(['name' => 'Prof. Initial']);

        $this->actingAs($teacher)
            ->getJson('/api/teacher/profile')
            ->assertOk()
            ->assertJsonPath('profile.name', 'Prof. Initial')
            ->assertJsonPath('profile.role', 'teacher');

        $this->actingAs($teacher)
            ->putJson('/api/teacher/profile', [
                'name' => 'Prof. Updated',
                'display_name' => 'Prof. U',
                'professional_title' => 'Senior Science Instructor',
                'bio' => 'Teaching biology and chemistry.',
                'role' => 'student',
            ])
            ->assertOk()
            ->assertJsonPath('profile.name', 'Prof. Updated')
            ->assertJsonPath('profile.display_name', 'Prof. U')
            ->assertJsonPath('profile.professional_title', 'Senior Science Instructor')
            ->assertJsonPath('profile.bio', 'Teaching biology and chemistry.')
            ->assertJsonPath('profile.role', 'teacher');

        $this->assertSame(User::ROLE_TEACHER, $teacher->fresh()->role);
    }

    public function test_teacher_can_upload_replace_and_remove_avatar(): void
    {
        Storage::fake('local');
        $teacher = $this->makeTeacher();

        $first = UploadedFile::fake()->image('avatar1.png', 200, 200);
        $this->actingAs($teacher)
            ->post('/api/teacher/profile/avatar', ['avatar' => $first])
            ->assertOk();

        $firstPath = $teacher->fresh()->avatar_path;
        $this->assertNotNull($firstPath);
        Storage::disk('local')->assertExists($firstPath);

        $second = UploadedFile::fake()->image('avatar2.webp', 200, 200);
        $this->actingAs($teacher)
            ->post('/api/teacher/profile/avatar', ['avatar' => $second])
            ->assertOk();

        $secondPath = $teacher->fresh()->avatar_path;
        $this->assertNotSame($firstPath, $secondPath);
        Storage::disk('local')->assertMissing($firstPath);
        Storage::disk('local')->assertExists($secondPath);

        $this->actingAs($teacher)
            ->deleteJson('/api/teacher/profile/avatar')
            ->assertOk()
            ->assertJsonPath('profile.avatar_url', null);

        $this->assertNull($teacher->fresh()->avatar_path);
        Storage::disk('local')->assertMissing($secondPath);
    }

    public function test_avatar_upload_rejects_invalid_and_oversized_files(): void
    {
        Storage::fake('local');
        $teacher = $this->makeTeacher();

        $badType = UploadedFile::fake()->create('notes.pdf', 100, 'application/pdf');
        $this->actingAs($teacher)
            ->postJson('/api/teacher/profile/avatar', ['avatar' => $badType])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('avatar');

        $tooBig = UploadedFile::fake()->image('huge.png')->size(3000);
        $this->actingAs($teacher)
            ->postJson('/api/teacher/profile/avatar', ['avatar' => $tooBig])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('avatar');
    }

    public function test_teacher_email_change_requires_current_password_and_resets_verification(): void
    {
        $teacher = $this->makeTeacher([
            'email' => 'old@school.test',
            'password' => Hash::make('StrongPass123'),
            'email_verified_at' => now(),
        ]);

        $this->actingAs($teacher)
            ->putJson('/api/teacher/profile/email', [
                'email' => 'new@school.test',
                'current_password' => 'WrongPass123',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('current_password');

        $this->actingAs($teacher)
            ->putJson('/api/teacher/profile/email', [
                'email' => 'NEW@school.test',
                'current_password' => 'StrongPass123',
            ])
            ->assertOk()
            ->assertJsonPath('profile.email', 'new@school.test')
            ->assertJsonPath('profile.email_verified_at', null);

        $this->assertSame('new@school.test', $teacher->fresh()->email);
        $this->assertNull($teacher->fresh()->email_verified_at);
    }

    public function test_teacher_password_change_verifies_current_password_and_hashes_new_password(): void
    {
        $teacher = $this->makeTeacher([
            'password' => Hash::make('StrongPass123'),
        ]);

        $this->actingAs($teacher)
            ->putJson('/api/teacher/profile/password', [
                'current_password' => 'WrongPass123',
                'password' => 'NewStrongPass456',
                'password_confirmation' => 'NewStrongPass456',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('current_password');

        $this->actingAs($teacher)
            ->putJson('/api/teacher/profile/password', [
                'current_password' => 'StrongPass123',
                'password' => 'NewStrongPass456',
                'password_confirmation' => 'NewStrongPass456',
            ])
            ->assertOk();

        $this->assertTrue(Hash::check('NewStrongPass456', $teacher->fresh()->password));
    }
}
