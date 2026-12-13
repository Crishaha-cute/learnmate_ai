<?php

namespace Tests\Feature;

use App\Models\Passkey;
use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class PasskeyAuthenticationTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        if (config('database.default') !== 'sqlite' || config('database.connections.sqlite.database') !== ':memory:') {
            throw new \LogicException('Passkey tests require isolated in-memory SQLite.');
        }
        $this->artisan('migrate', ['--no-interaction' => true])->assertExitCode(0);
        config(['webauthn.rp_id' => 'localhost', 'webauthn.rp_name' => 'LearnMate AI']);
    }

    public function test_private_passkey_endpoints_require_authentication(): void
    {
        $this->getJson('/api/passkeys')->assertUnauthorized();
        $this->postJson('/api/passkeys/register/options', ['password' => 'Secret123'])->assertUnauthorized();
        $this->postJson('/api/passkeys/register/verify')->assertUnauthorized();
        $this->patchJson('/api/passkeys/1', ['device_name' => 'Laptop'])->assertUnauthorized();
        $this->deleteJson('/api/passkeys/1', ['password' => 'Secret123'])->assertUnauthorized();
    }

    public function test_user_can_register_multiple_passkeys_rename_login_after_logout_and_remove(): void
    {
        $user = User::factory()->create([
            'password' => Hash::make('Password123'),
            'role' => User::ROLE_STUDENT,
        ]);

        // Reauthentication required and verified
        $this->actingAs($user, 'sanctum')
            ->postJson('/api/passkeys/register/options', ['password' => 'WrongPass'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('password');

        // 1. Register first passkey with real EC P-256 WebAuthn payload
        $key1 = $this->generateEcKeyPair();
        $credId1 = random_bytes(32);

        $opt1 = $this->actingAs($user, 'sanctum')
            ->postJson('/api/passkeys/register/options', [
                'password' => 'Password123',
                'device_name' => 'MacBook Touch ID',
            ])
            ->assertOk();

        $challenge1 = $opt1->json('data.publicKey.challenge');
        $token1 = $opt1->json('data.challenge_token');

        $regPayload1 = $this->buildAttestationPayload($credId1, $key1['pubX'], $key1['pubY'], $challenge1, 'https://localhost');

        $regRes1 = $this->actingAs($user, 'sanctum')
            ->postJson('/api/passkeys/register/verify', [
                'challenge_token' => $token1,
                'device_name' => 'MacBook Touch ID',
                'credential' => $regPayload1,
            ])
            ->assertCreated()
            ->assertJsonPath('data.passkey.device_name', 'MacBook Touch ID')
            ->assertJsonMissingPath('data.passkey.public_key');

        $passkeyId1 = $regRes1->json('data.passkey.id');

        // Replay of same registration challenge must fail
        $this->actingAs($user, 'sanctum')
            ->postJson('/api/passkeys/register/verify', [
                'challenge_token' => $token1,
                'credential' => $regPayload1,
            ])
            ->assertUnprocessable();

        // 2. Register second device
        $key2 = $this->generateEcKeyPair();
        $credId2 = random_bytes(32);
        $opt2 = $this->actingAs($user, 'sanctum')
            ->postJson('/api/passkeys/register/options', [
                'password' => 'Password123',
                'device_name' => 'iPhone Face ID',
            ])
            ->assertOk();

        $regPayload2 = $this->buildAttestationPayload($credId2, $key2['pubX'], $key2['pubY'], $opt2->json('data.publicKey.challenge'), 'https://localhost');
        $this->actingAs($user, 'sanctum')
            ->postJson('/api/passkeys/register/verify', [
                'challenge_token' => $opt2->json('data.challenge_token'),
                'device_name' => 'iPhone Face ID',
                'credential' => $regPayload2,
            ])
            ->assertCreated();

        $this->actingAs($user, 'sanctum')
            ->getJson('/api/passkeys')
            ->assertOk()
            ->assertJsonCount(2, 'data.passkeys');

        // Rename device
        $this->actingAs($user, 'sanctum')
            ->patchJson("/api/passkeys/{$passkeyId1}", ['device_name' => 'Work Laptop'])
            ->assertOk()
            ->assertJsonPath('data.passkey.device_name', 'Work Laptop');

        // Other user cannot modify or delete
        $other = User::factory()->create(['password' => Hash::make('Password123')]);
        $this->actingAs($other, 'sanctum')
            ->patchJson("/api/passkeys/{$passkeyId1}", ['device_name' => 'Hacked'])
            ->assertNotFound();

        // Logout clears session, preserves passkeys
        $this->actingAs($user, 'web')->post('/logout')->assertNoContent();
        $this->assertGuest('web');
        $this->assertDatabaseCount('passkeys', 2);

        // 3. Login with passkey after logout
        $loginOpt = $this->postJson('/api/passkeys/login/options', ['email' => $user->email])->assertOk();
        $loginChallenge = $loginOpt->json('data.publicKey.challenge');
        $loginToken = $loginOpt->json('data.challenge_token');

        $assertion = $this->buildAssertionPayload($credId1, $key1['privateKey'], $loginChallenge, 'https://localhost', 1, (string) $user->id);

        $this->postJson('/api/passkeys/login/verify', [
            'challenge_token' => $loginToken,
            'credential' => $assertion,
        ])
            ->assertOk()
            ->assertJsonPath('user.id', $user->id)
            ->assertJsonPath('user.email', $user->email);

        $this->assertAuthenticatedAs($user, 'web');
        $this->assertSame(1, Passkey::query()->findOrFail($passkeyId1)->sign_count);
        $this->assertNotNull(Passkey::query()->findOrFail($passkeyId1)->last_used_at);

        // Replay of same login challenge must fail
        $this->postJson('/api/passkeys/login/verify', [
            'challenge_token' => $loginToken,
            'credential' => $assertion,
        ])->assertUnprocessable();

        // 4. Delete passkey requires reauthentication
        $this->actingAs($user, 'sanctum')
            ->deleteJson("/api/passkeys/{$passkeyId1}", ['password' => 'Wrong'])
            ->assertUnprocessable();

        $this->actingAs($user, 'sanctum')
            ->deleteJson("/api/passkeys/{$passkeyId1}", ['password' => 'Password123'])
            ->assertOk();

        $this->assertDatabaseMissing('passkeys', ['id' => $passkeyId1]);
    }

    public function test_invalid_signature_wrong_origin_and_expired_challenge_are_rejected(): void
    {
        $user = User::factory()->create(['password' => Hash::make('Password123')]);
        $key = $this->generateEcKeyPair();
        $credId = random_bytes(32);

        $opt = $this->actingAs($user, 'sanctum')
            ->postJson('/api/passkeys/register/options', ['password' => 'Password123'])
            ->assertOk();

        // Wrong origin must be rejected
        $badOriginPayload = $this->buildAttestationPayload($credId, $key['pubX'], $key['pubY'], $opt->json('data.publicKey.challenge'), 'https://evil.example.com');
        $this->actingAs($user, 'sanctum')
            ->postJson('/api/passkeys/register/verify', [
                'challenge_token' => $opt->json('data.challenge_token'),
                'credential' => $badOriginPayload,
            ])
            ->assertUnprocessable();

        // Valid registration
        $optValid = $this->actingAs($user, 'sanctum')
            ->postJson('/api/passkeys/register/options', ['password' => 'Password123'])
            ->assertOk();
        $validPayload = $this->buildAttestationPayload($credId, $key['pubX'], $key['pubY'], $optValid->json('data.publicKey.challenge'), 'https://localhost');
        $this->actingAs($user, 'sanctum')
            ->postJson('/api/passkeys/register/verify', [
                'challenge_token' => $optValid->json('data.challenge_token'),
                'credential' => $validPayload,
            ])
            ->assertCreated();

        // Tampered signature on login must be rejected
        $loginOpt = $this->postJson('/api/passkeys/login/options')->assertOk();
        $otherKey = $this->generateEcKeyPair();
        $badSigAssertion = $this->buildAssertionPayload($credId, $otherKey['privateKey'], $loginOpt->json('data.publicKey.challenge'), 'https://localhost', 1);

        $this->postJson('/api/passkeys/login/verify', [
            'challenge_token' => $loginOpt->json('data.challenge_token'),
            'credential' => $badSigAssertion,
        ])->assertUnprocessable();

        // Expired challenge must be rejected
        config(['webauthn.challenge_ttl_seconds' => 60]);
        $expOpt = $this->postJson('/api/passkeys/login/options')->assertOk();
        $this->travel(120)->seconds();
        $expAssertion = $this->buildAssertionPayload($credId, $key['privateKey'], $expOpt->json('data.publicKey.challenge'), 'https://localhost', 2);

        $this->postJson('/api/passkeys/login/verify', [
            'challenge_token' => $expOpt->json('data.challenge_token'),
            'credential' => $expAssertion,
        ])->assertUnprocessable();
    }

    private function generateEcKeyPair(): array
    {
        $args = [
            'curve_name' => 'prime256v1',
            'private_key_type' => OPENSSL_KEYTYPE_EC,
        ];
        $cnf = PHP_BINARY ? dirname(PHP_BINARY).'\\extras\\ssl\\openssl.cnf' : '';
        if ($cnf && is_file($cnf)) {
            $args['config'] = $cnf;
        }
        $res = openssl_pkey_new($args);
        $this->assertNotFalse($res, 'OpenSSL EC key generation failed: '.openssl_error_string());
        $details = openssl_pkey_get_details($res);

        return [
            'privateKey' => $res,
            'pubX' => str_pad($details['ec']['x'], 32, "\x00", STR_PAD_LEFT),
            'pubY' => str_pad($details['ec']['y'], 32, "\x00", STR_PAD_LEFT),
        ];
    }

    private function buildAttestationPayload(string $credId, string $pubX, string $pubY, string $challengeB64Url, string $origin): array
    {
        $clientData = json_encode([
            'type' => 'webauthn.create',
            'challenge' => $challengeB64Url,
            'origin' => $origin,
            'crossOrigin' => false,
        ], JSON_UNESCAPED_SLASHES);

        // COSE EC2 ES256 key map: {1: 2, 3: -7, -1: 1, -2: pubX, -3: pubY}
        $coseKey = "\xa5"
            ."\x01\x02"
            ."\x03\x26"
            ."\x20\x01"
            ."\x21\x58\x20".$pubX
            ."\x22\x58\x20".$pubY;

        $rpIdHash = hash('sha256', 'localhost', true);
        $flags = chr(0x45); // UP | UV | AT
        $signCount = pack('N', 0);
        $aaguid = str_repeat("\x00", 16);
        $credIdLen = pack('n', strlen($credId));
        $authData = $rpIdHash.$flags.$signCount.$aaguid.$credIdLen.$credId.$coseKey;

        // CBOR map: {"fmt": "none", "attStmt": {}, "authData": <bytes>}
        $attObj = "\xa3"
            ."\x63fmt\x64none"
            ."\x67attStmt\xa0"
            ."\x68authData".$this->cborBytes($authData);

        $idB64 = $this->b64u($credId);

        return [
            'id' => $idB64,
            'rawId' => $idB64,
            'type' => 'public-key',
            'response' => [
                'clientDataJSON' => $this->b64u($clientData),
                'attestationObject' => $this->b64u($attObj),
                'transports' => ['internal'],
            ],
        ];
    }

    private function buildAssertionPayload(string $credId, $privateKey, string $challengeB64Url, string $origin, int $signCount, ?string $userHandle = null): array
    {
        $clientData = json_encode([
            'type' => 'webauthn.get',
            'challenge' => $challengeB64Url,
            'origin' => $origin,
            'crossOrigin' => false,
        ], JSON_UNESCAPED_SLASHES);

        $rpIdHash = hash('sha256', 'localhost', true);
        $flags = chr(0x05); // UP | UV
        $authData = $rpIdHash.$flags.pack('N', $signCount);
        $clientDataHash = hash('sha256', $clientData, true);

        openssl_sign($authData.$clientDataHash, $signature, $privateKey, OPENSSL_ALGO_SHA256);

        $idB64 = $this->b64u($credId);

        return [
            'id' => $idB64,
            'rawId' => $idB64,
            'type' => 'public-key',
            'response' => [
                'clientDataJSON' => $this->b64u($clientData),
                'authenticatorData' => $this->b64u($authData),
                'signature' => $this->b64u($signature),
                'userHandle' => $userHandle !== null ? $this->b64u($userHandle) : null,
            ],
        ];
    }

    private function cborBytes(string $bytes): string
    {
        $len = strlen($bytes);
        if ($len < 24) return chr(0x40 | $len).$bytes;
        if ($len < 256) return "\x58".chr($len).$bytes;

        return "\x59".pack('n', $len).$bytes;
    }

    private function b64u(string $bin): string
    {
        return rtrim(strtr(base64_encode($bin), '+/', '-_'), '=');
    }
}
