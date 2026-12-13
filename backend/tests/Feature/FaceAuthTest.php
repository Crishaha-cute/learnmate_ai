<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\UserFaceProfile;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class FaceAuthTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        if (config('database.default') !== 'sqlite' || config('database.connections.sqlite.database') !== ':memory:') {
            throw new \LogicException('Face auth tests require isolated in-memory SQLite.');
        }
        $this->artisan('migrate', ['--no-interaction' => true])->assertExitCode(0);
    }

    public function test_private_face_auth_endpoints_require_authentication(): void
    {
        $this->getJson('/api/face-auth/status')->assertUnauthorized();
        $this->postJson('/api/face-auth/register/challenge')->assertUnauthorized();
        $this->postJson('/api/face-auth/register')->assertUnauthorized();
        $this->deleteJson('/api/face-auth', ['password' => 'Secret123'])->assertUnauthorized();
    }

    public function test_face_registration_login_replay_rejection_and_deletion_flow(): void
    {
        $user = User::factory()->create([
            'password' => Hash::make('Password123'),
            'role' => User::ROLE_STUDENT,
        ]);

        $embedding = $this->makeEmbedding(1.0, 0.2);

        // 1. Register challenge & consent enforcement
        $ch = $this->actingAs($user, 'sanctum')
            ->postJson('/api/face-auth/register/challenge')
            ->assertOk();

        $token = $ch->json('data.challenge_token');
        $steps = $ch->json('data.liveness_steps');

        // Missing consent rejected
        $this->actingAs($user, 'sanctum')
            ->postJson('/api/face-auth/register', [
                'challenge_token' => $token,
                'consent' => false,
                'embedding' => $embedding,
                'liveness' => ['passed' => true, 'completed_steps' => $steps],
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('consent');

        // Re-issue challenge and register with consent
        $ch2 = $this->actingAs($user, 'sanctum')
            ->postJson('/api/face-auth/register/challenge')
            ->assertOk();
        $token2 = $ch2->json('data.challenge_token');
        $steps2 = $ch2->json('data.liveness_steps');

        $regRes = $this->actingAs($user, 'sanctum')
            ->postJson('/api/face-auth/register', [
                'challenge_token' => $token2,
                'consent' => true,
                'embedding' => $embedding,
                'liveness' => ['passed' => true, 'completed_steps' => $steps2],
            ])
            ->assertCreated()
            ->assertJsonPath('data.registered', true)
            ->assertJsonMissingPath('data.encrypted_template');

        $this->assertNotNull($regRes->json('data.consented_at'));

        // Stored template must be encrypted (not plaintext JSON array)
        $profile = UserFaceProfile::query()->where('user_id', $user->id)->firstOrFail();
        $this->assertStringStartsWith('eyJ', $profile->encrypted_template);
        $this->assertStringNotContainsString('0.122', $profile->encrypted_template);

        // Logout clears session, keeps encrypted face profile
        $this->actingAs($user, 'web')->post('/logout')->assertNoContent();
        $this->assertGuest('web');
        $this->assertDatabaseCount('user_face_profiles', 1);

        // 2. Email-first Face Login
        $loginCh = $this->postJson('/api/face-auth/login/challenge', [
            'email' => $user->email,
        ])->assertOk();

        $loginToken = $loginCh->json('data.challenge_token');
        $loginSteps = $loginCh->json('data.liveness_steps');

        // Slightly noisy matching embedding (same person)
        $liveMatch = $this->makeEmbedding(1.0, 0.205);

        $this->postJson('/api/face-auth/login/verify', [
            'challenge_token' => $loginToken,
            'email' => $user->email,
            'embedding' => $liveMatch,
            'liveness' => ['passed' => true, 'completed_steps' => $loginSteps],
        ])
            ->assertOk()
            ->assertJsonPath('user.id', $user->id)
            ->assertJsonPath('user.email', $user->email);

        $this->assertAuthenticatedAs($user, 'web');

        // Replay of same challenge must fail
        $this->postJson('/api/face-auth/login/verify', [
            'challenge_token' => $loginToken,
            'email' => $user->email,
            'embedding' => $liveMatch,
            'liveness' => ['passed' => true, 'completed_steps' => $loginSteps],
        ])->assertUnprocessable();

        // 3. Delete face profile requires reauthentication
        $this->actingAs($user, 'sanctum')
            ->deleteJson('/api/face-auth', ['password' => 'WrongPass'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('password');

        $this->actingAs($user, 'sanctum')
            ->deleteJson('/api/face-auth', ['password' => 'Password123'])
            ->assertOk()
            ->assertJsonPath('data.registered', false);

        $this->assertDatabaseCount('user_face_profiles', 0);
    }

    public function test_incorrect_face_liveness_failure_expired_challenge_and_lockout(): void
    {
        $user = User::factory()->create(['password' => Hash::make('Password123')]);
        $registered = $this->makeEmbedding(1.0, 0.0);
        $impostor = $this->makeEmbedding(0.0, 1.0); // orthogonal -> distance ~1.414, cosine ~0

        $ch = $this->actingAs($user, 'sanctum')->postJson('/api/face-auth/register/challenge')->assertOk();
        $this->actingAs($user, 'sanctum')->postJson('/api/face-auth/register', [
            'challenge_token' => $ch->json('data.challenge_token'),
            'consent' => true,
            'embedding' => $registered,
            'liveness' => ['passed' => true, 'completed_steps' => $ch->json('data.liveness_steps')],
        ])->assertCreated();

        // Failed liveness rejected
        $livenessCh = $this->postJson('/api/face-auth/login/challenge', ['email' => $user->email])->assertOk();
        $this->postJson('/api/face-auth/login/verify', [
            'challenge_token' => $livenessCh->json('data.challenge_token'),
            'email' => $user->email,
            'embedding' => $registered,
            'liveness' => ['passed' => false, 'completed_steps' => $livenessCh->json('data.liveness_steps')],
        ])->assertUnprocessable();

        // Expired challenge rejected
        $expCh = $this->postJson('/api/face-auth/login/challenge', ['email' => $user->email])->assertOk();
        $this->travel(240)->seconds();
        $this->postJson('/api/face-auth/login/verify', [
            'challenge_token' => $expCh->json('data.challenge_token'),
            'email' => $user->email,
            'embedding' => $registered,
            'liveness' => ['passed' => true, 'completed_steps' => $expCh->json('data.liveness_steps')],
        ])->assertUnprocessable();

        // 4 more failed attempts -> 5 total triggers 15-minute lockout (429)
        for ($i = 0; $i < 3; $i++) {
            $badCh = $this->postJson('/api/face-auth/login/challenge', ['email' => $user->email])->assertOk();
            $this->postJson('/api/face-auth/login/verify', [
                'challenge_token' => $badCh->json('data.challenge_token'),
                'email' => $user->email,
                'embedding' => $impostor,
                'liveness' => ['passed' => true, 'completed_steps' => $badCh->json('data.liveness_steps')],
            ])->assertUnprocessable();
        }

        $lockCh = $this->postJson('/api/face-auth/login/challenge', ['email' => $user->email])->assertOk();
        $this->postJson('/api/face-auth/login/verify', [
            'challenge_token' => $lockCh->json('data.challenge_token'),
            'email' => $user->email,
            'embedding' => $impostor,
            'liveness' => ['passed' => true, 'completed_steps' => $lockCh->json('data.liveness_steps')],
        ])->assertStatus(429);

        // Challenge endpoint also blocked while locked out
        $this->postJson('/api/face-auth/login/challenge', ['email' => $user->email])
            ->assertStatus(429);
    }

    private function makeEmbedding(float $a, float $b): array
    {
        $vec = array_fill(0, 128, 0.0);
        for ($i = 0; $i < 64; $i++) {
            $vec[$i] = $a;
        }
        for ($i = 64; $i < 128; $i++) {
            $vec[$i] = $b;
        }

        return $vec;
    }
}
