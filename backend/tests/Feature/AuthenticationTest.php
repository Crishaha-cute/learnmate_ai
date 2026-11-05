<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Http\Middleware\EnsureFrontendRequestsAreStateful;
use Tests\TestCase;

class AuthenticationTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        // Never reset the application's MySQL database, even if test env is misconfigured.
        if (config('database.default') !== 'sqlite' || config('database.connections.sqlite.database') !== ':memory:') {
            throw new \LogicException('Authentication tests require isolated in-memory SQLite.');
        }
        $this->artisan('migrate', ['--no-interaction' => true])->assertExitCode(0);
    }

    private function registration(array $overrides = []): array
    {
        return array_merge(['name' => 'Study Learner', 'email' => 'learner@example.test', 'password' => 'StrongPass123', 'password_confirmation' => 'StrongPass123'], $overrides);
    }

    public function test_registration_hashes_password_and_establishes_session(): void
    {
        $this->postJson('/register', $this->registration())->assertCreated()->assertJsonPath('user.email', 'learner@example.test')->assertJsonMissingPath('user.password')->assertJsonMissingPath('user.remember_token');
        $user = User::where('email', 'learner@example.test')->firstOrFail();
        $this->assertTrue(Hash::check('StrongPass123', $user->password));
        $this->assertAuthenticatedAs($user);
        $this->getJson('/api/user')->assertOk()->assertJsonPath('id', $user->id);
    }

    public function test_duplicate_and_invalid_email_are_rejected(): void
    {
        User::factory()->create(['email' => 'learner@example.test']);
        $this->postJson('/register', $this->registration())->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->postJson('/register', $this->registration(['email' => 'invalid']))->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->assertDatabaseCount('users', 1);
    }

    public function test_malformed_fields_return_validation_errors_instead_of_server_errors(): void
    {
        $this->postJson('/register', $this->registration(['email' => ['invalid']]))->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->postJson('/login', ['email' => ['invalid'], 'password' => ['invalid']])->assertUnprocessable()->assertJsonValidationErrors(['email', 'password']);
    }

    public function test_password_policy_and_confirmation_are_required(): void
    {
        $this->postJson('/register', $this->registration(['password' => 'weak', 'password_confirmation' => 'weak']))->assertUnprocessable()->assertJsonValidationErrors('password');
        $this->postJson('/register', $this->registration(['password_confirmation' => 'different']))->assertUnprocessable()->assertJsonValidationErrors('password');
        $this->assertDatabaseCount('users', 0);
    }

    public function test_bcrypt_does_not_silently_truncate_long_passwords(): void
    {
        $password = 'Ab1'.str_repeat('x', 70);
        $this->postJson('/register', $this->registration(['password' => $password, 'password_confirmation' => $password]))->assertUnprocessable()->assertJsonValidationErrors('password');
        $this->assertDatabaseCount('users', 0);
    }

    public function test_wrong_password_has_generic_error_and_correct_credentials_log_in(): void
    {
        $user = User::factory()->create(['email' => 'learner@example.test', 'password' => Hash::make('StrongPass123')]);
        $this->postJson('/login', ['email' => $user->email, 'password' => 'wrong'])->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->assertGuest();
        $this->postJson('/login', ['email' => 'LEARNER@example.test', 'password' => 'StrongPass123', 'remember' => true])->assertOk()->assertJsonPath('user.id', $user->id)->assertJsonMissingPath('user.password');
        $this->assertAuthenticatedAs($user);
    }

    public function test_login_is_rate_limited(): void
    {
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/login', ['email' => 'limited@example.test', 'password' => 'wrong'])->assertUnprocessable();
        }
        $this->postJson('/login', ['email' => 'limited@example.test', 'password' => 'wrong'])->assertStatus(429);
    }

    public function test_private_endpoints_reject_guests(): void
    {
        $this->getJson('/api/user')->assertUnauthorized();
        $this->patchJson('/api/user', ['name' => 'New Name'])->assertUnauthorized();
        $this->postJson('/logout')->assertUnauthorized();
    }

    public function test_logout_invalidates_session(): void
    {
        $user = User::factory()->create();
        $this->actingAs($user)->postJson('/logout')->assertNoContent();
        $this->assertGuest('web');
        Auth::forgetGuards();
        $this->getJson('/api/user')->assertUnauthorized();
    }

    public function test_profile_name_update_cannot_change_privileged_fields(): void
    {
        $user = User::factory()->create();
        $this->actingAs($user)->patchJson('/api/user', ['name' => 'Updated Name', 'email' => 'other@example.test', 'password' => 'bad'])->assertOk()->assertJsonPath('name', 'Updated Name');
        $this->assertSame($user->email, $user->fresh()->email);
    }

    public function test_cors_allows_only_configured_frontend_and_sends_credentials(): void
    {
        $this->withHeaders(['Origin' => 'http://localhost:5173', 'Access-Control-Request-Method' => 'POST', 'Access-Control-Request-Headers' => 'Content-Type,X-XSRF-TOKEN'])->options('/login')->assertNoContent()->assertHeader('Access-Control-Allow-Origin', 'http://localhost:5173')->assertHeader('Access-Control-Allow-Credentials', 'true');
        $response = $this->withHeaders(['Origin' => 'https://untrusted.example', 'Access-Control-Request-Method' => 'POST'])->options('/login');
        $this->assertNotSame('https://untrusted.example', $response->headers->get('Access-Control-Allow-Origin'));
        $this->assertNotSame('*', $response->headers->get('Access-Control-Allow-Origin'));
    }

    public function test_configured_frontend_origins_are_recognized_as_stateful_spa_requests(): void
    {
        foreach (config('cors.allowed_origins') as $origin) {
            $request = Request::create('/api/pet');
            $request->headers->set('referer', $origin.'/dashboard');
            $this->assertTrue(EnsureFrontendRequestsAreStateful::fromFrontend($request), 'Sanctum must trust the configured frontend: '.$origin);
        }

        $request = Request::create('/api/pet');
        $request->headers->set('referer', 'https://untrusted.example/dashboard');
        $this->assertFalse(EnsureFrontendRequestsAreStateful::fromFrontend($request));
    }

    public function test_csrf_endpoint_issues_session_cookie_with_http_only(): void
    {
        $response = $this->get('/sanctum/csrf-cookie')->assertNoContent();
        $cookies = collect($response->headers->getCookies());
        $session = $cookies->first(fn ($cookie) => $cookie->getName() === config('session.cookie'));
        $this->assertNotNull($session);
        $this->assertTrue($session->isHttpOnly());
        $this->assertSame('lax', $session->getSameSite());
        $this->assertNotNull($cookies->first(fn ($cookie) => $cookie->getName() === 'XSRF-TOKEN'));
    }
}
