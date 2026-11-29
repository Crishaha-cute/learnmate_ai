<?php

namespace Tests\Feature;

use App\Models\User;
use Laravel\Socialite\Contracts\User as SocialiteUser;
use Laravel\Socialite\Facades\Socialite;
use Mockery;
use Tests\TestCase;

class GoogleAuthTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        if (config('database.default') !== 'sqlite' || config('database.connections.sqlite.database') !== ':memory:') {
            throw new \LogicException('GoogleAuthTest requires isolated in-memory SQLite.');
        }
        $this->artisan('migrate', ['--no-interaction' => true])->assertExitCode(0);
    }

    private function configureGoogle(): void
    {
        config()->set('services.google', [
            'client_id' => 'test-client-id',
            'client_secret' => 'test-client-secret',
            'redirect' => 'http://localhost:5173/backend/auth/google/callback',
        ]);
    }

    public function test_redirect_returns_error_when_google_is_not_configured(): void
    {
        config()->set('services.google', [
            'client_id' => null,
            'client_secret' => null,
            'redirect' => null,
        ]);

        $this->get('/auth/google/redirect')
            ->assertRedirect('http://localhost:5173/login?oauth_error=not_configured');
    }

    public function test_redirect_forwards_to_google_when_configured(): void
    {
        $this->configureGoogle();

        $provider = Mockery::mock();
        $provider->shouldReceive('redirect')
            ->once()
            ->andReturn(redirect()->away('https://accounts.google.com/o/oauth2/auth?state=test'));

        Socialite::shouldReceive('driver')->with('google')->once()->andReturn($provider);

        $this->get('/auth/google/redirect')
            ->assertRedirect('https://accounts.google.com/o/oauth2/auth?state=test');
    }

    public function test_callback_creates_user_and_logs_in(): void
    {
        $this->configureGoogle();

        $socialiteUser = Mockery::mock(SocialiteUser::class);
        $socialiteUser->shouldReceive('getId')->andReturn('google-123');
        $socialiteUser->shouldReceive('getEmail')->andReturn('NewUser@Example.com');
        $socialiteUser->shouldReceive('getName')->andReturn('New Google User');
        $socialiteUser->shouldReceive('getNickname')->andReturn(null);
        $socialiteUser->shouldReceive('getRaw')->andReturn(['email_verified' => true]);

        $provider = Mockery::mock();
        $provider->shouldReceive('user')->once()->andReturn($socialiteUser);

        Socialite::shouldReceive('driver')->with('google')->once()->andReturn($provider);

        $this->get('/auth/google/callback')
            ->assertRedirect('http://localhost:5173/dashboard');

        $user = User::where('email', 'newuser@example.com')->firstOrFail();
        $this->assertSame('google-123', $user->google_id);
        $this->assertNull($user->password);
        $this->assertNotNull($user->email_verified_at);
        $this->assertAuthenticatedAs($user);
        $this->getJson('/api/user')->assertOk()->assertJsonPath('id', $user->id);
    }

    public function test_callback_links_existing_user_by_email_without_duplicating(): void
    {
        $this->configureGoogle();
        $existing = User::factory()->create(['email' => 'existing@example.com', 'email_verified_at' => null]);

        $socialiteUser = Mockery::mock(SocialiteUser::class);
        $socialiteUser->shouldReceive('getId')->andReturn('google-456');
        $socialiteUser->shouldReceive('getEmail')->andReturn('existing@example.com');
        $socialiteUser->shouldReceive('getName')->andReturn('Existing User');
        $socialiteUser->shouldReceive('getNickname')->andReturn(null);
        $socialiteUser->shouldReceive('getRaw')->andReturn(['email_verified' => true]);

        $provider = Mockery::mock();
        $provider->shouldReceive('user')->once()->andReturn($socialiteUser);

        Socialite::shouldReceive('driver')->with('google')->once()->andReturn($provider);

        $this->get('/auth/google/callback')
            ->assertRedirect('http://localhost:5173/dashboard');

        $this->assertDatabaseCount('users', 1);
        $existing->refresh();
        $this->assertSame('google-456', $existing->google_id);
        $this->assertNotNull($existing->email_verified_at);
        $this->assertAuthenticatedAs($existing);
    }

    public function test_callback_handles_cancelled_oauth_flow(): void
    {
        $this->configureGoogle();

        $this->get('/auth/google/callback?error=access_denied')
            ->assertRedirect('http://localhost:5173/login?oauth_error=cancelled');

        $this->assertGuest();
    }

    public function test_teacher_google_callback_creates_teacher_and_redirects_to_teacher_dashboard(): void
    {
        $this->configureGoogle();

        $socialiteUser = Mockery::mock(SocialiteUser::class);
        $socialiteUser->shouldReceive('getId')->andReturn('google-teacher-1');
        $socialiteUser->shouldReceive('getEmail')->andReturn('prof@school.test');
        $socialiteUser->shouldReceive('getName')->andReturn('Prof. Google');
        $socialiteUser->shouldReceive('getNickname')->andReturn(null);
        $socialiteUser->shouldReceive('getRaw')->andReturn(['email_verified' => true]);

        $provider = Mockery::mock();
        $provider->shouldReceive('user')->once()->andReturn($socialiteUser);

        Socialite::shouldReceive('driver')->with('google')->once()->andReturn($provider);

        $this->withSession(['google_auth_role' => User::ROLE_TEACHER])
            ->get('/auth/google/callback')
            ->assertRedirect('http://localhost:5173/teacher/dashboard');

        $user = User::where('email', 'prof@school.test')->firstOrFail();
        $this->assertSame(User::ROLE_TEACHER, $user->role);
        $this->assertAuthenticatedAs($user);
    }

    public function test_teacher_google_callback_blocks_student_account_without_escalating_role(): void
    {
        $this->configureGoogle();
        $student = User::factory()->create(['email' => 'student@school.test']);
        $student->role = User::ROLE_STUDENT;
        $student->save();

        $socialiteUser = Mockery::mock(SocialiteUser::class);
        $socialiteUser->shouldReceive('getId')->andReturn('google-student-1');
        $socialiteUser->shouldReceive('getEmail')->andReturn('student@school.test');
        $socialiteUser->shouldReceive('getName')->andReturn('Student User');
        $socialiteUser->shouldReceive('getNickname')->andReturn(null);
        $socialiteUser->shouldReceive('getRaw')->andReturn(['email_verified' => true]);

        $provider = Mockery::mock();
        $provider->shouldReceive('user')->once()->andReturn($socialiteUser);

        Socialite::shouldReceive('driver')->with('google')->once()->andReturn($provider);

        $this->withSession(['google_auth_role' => User::ROLE_TEACHER])
            ->get('/auth/google/callback')
            ->assertRedirect('http://localhost:5173/teacher/login?oauth_error=wrong_role');

        $this->assertGuest();
        $this->assertSame(User::ROLE_STUDENT, $student->fresh()->role);
    }
}
