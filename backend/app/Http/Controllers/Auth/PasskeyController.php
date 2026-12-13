<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\Passkey;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use lbuchs\WebAuthn\Binary\ByteBuffer;
use lbuchs\WebAuthn\WebAuthn;
use lbuchs\WebAuthn\WebAuthnException;

class PasskeyController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        return response()->json([
            'data' => [
                'has_password' => $user->password !== null,
                'passkeys' => $user->passkeys()
                    ->orderByDesc('created_at')
                    ->get()
                    ->map(fn (Passkey $passkey) => $this->serializePasskey($passkey))
                    ->values(),
            ],
        ]);
    }

    public function registerOptions(Request $request): JsonResponse
    {
        $user = $request->user();
        $this->verifyReauthentication($request, $user);

        $data = $request->validate([
            'device_name' => ['nullable', 'string', 'max:80'],
        ]);

        $webAuthn = $this->makeWebAuthn($request);
        $excludeIds = $user->passkeys()
            ->pluck('credential_id')
            ->map(fn (string $id) => $this->base64UrlDecode($id))
            ->filter()
            ->values()
            ->all();

        $args = $webAuthn->getCreateArgs(
            (string) $user->id,
            $user->email,
            $user->name,
            60,
            'preferred',
            'preferred',
            false,
            $excludeIds
        );

        // Clean non-standard extension hints and use 'none' attestation for broad OS credential manager compatibility.
        $args->publicKey->attestation = 'none';
        unset($args->publicKey->extensions);

        $challengeToken = Str::random(48);
        $challengeBin = $webAuthn->getChallenge()->getBinaryString();
        $ttl = max(60, (int) config('webauthn.challenge_ttl_seconds', 300));

        Cache::put(
            $this->challengeCacheKey('reg', $challengeToken),
            [
                'challenge' => base64_encode($challengeBin),
                'user_id' => $user->id,
                'rp_id' => $this->resolveRpId($request),
                'device_name' => trim((string) ($data['device_name'] ?? '')) ?: null,
                'expires_at' => now()->addSeconds($ttl)->timestamp,
            ],
            now()->addSeconds($ttl)
        );

        return response()->json([
            'data' => [
                'challenge_token' => $challengeToken,
                'publicKey' => $args->publicKey,
            ],
        ]);
    }

    public function registerVerify(Request $request): JsonResponse
    {
        $data = $request->validate([
            'challenge_token' => ['required', 'string', 'max:128'],
            'device_name' => ['nullable', 'string', 'max:80'],
            'credential' => ['required', 'array'],
            'credential.id' => ['required', 'string', 'max:1024'],
            'credential.response' => ['required', 'array'],
            'credential.response.clientDataJSON' => ['required', 'string'],
            'credential.response.attestationObject' => ['required', 'string'],
            'credential.response.transports' => ['nullable', 'array'],
            'credential.response.transports.*' => ['string', 'max:32'],
        ]);

        $user = $request->user();
        $pending = Cache::pull($this->challengeCacheKey('reg', $data['challenge_token']));

        if (! is_array($pending) || ($pending['user_id'] ?? null) !== $user->id) {
            throw ValidationException::withMessages([
                'challenge' => ['Your registration session expired or is invalid. Please try again.'],
            ]);
        }

        if (($pending['expires_at'] ?? 0) < now()->timestamp) {
            throw ValidationException::withMessages([
                'challenge' => ['Your registration challenge has expired. Please try again.'],
            ]);
        }

        $clientDataJSON = $this->base64UrlDecode($data['credential']['response']['clientDataJSON']);
        $attestationObject = $this->base64UrlDecode($data['credential']['response']['attestationObject']);
        $challengeBin = base64_decode((string) $pending['challenge'], true);

        if ($clientDataJSON === false || $attestationObject === false || $challengeBin === false) {
            throw ValidationException::withMessages([
                'credential' => ['Invalid passkey registration payload.'],
            ]);
        }

        try {
            $webAuthn = $this->makeWebAuthn($request, $pending['rp_id'] ?? null);
            $verified = $webAuthn->processCreate(
                $clientDataJSON,
                $attestationObject,
                $challengeBin,
                false,
                true,
                false,
                false
            );
        } catch (WebAuthnException $e) {
            throw ValidationException::withMessages([
                'credential' => ['Passkey verification failed: '.$e->getMessage()],
            ]);
        }

        $credentialIdBin = (string) $verified->credentialId;
        $credentialIdB64Url = $this->base64UrlEncode($credentialIdBin);
        $credentialHash = hash('sha256', $credentialIdBin);
        $deviceName = trim((string) ($data['device_name'] ?? $pending['device_name'] ?? ''));
        if ($deviceName === '') {
            $deviceName = $this->inferDeviceName($request->userAgent());
        }
        $deviceName = mb_substr($deviceName, 0, 80);

        $transports = array_values(array_unique(array_filter(
            $data['credential']['response']['transports'] ?? [],
            fn ($t) => is_string($t) && $t !== ''
        )));

        try {
            $passkey = Passkey::query()->create([
                'user_id' => $user->id,
                'credential_id' => $credentialIdB64Url,
                'credential_id_hash' => $credentialHash,
                'public_key' => (string) $verified->credentialPublicKey,
                'sign_count' => max(0, (int) ($verified->signatureCounter ?? 0)),
                'device_name' => $deviceName,
                'transports' => $transports ?: null,
            ]);
        } catch (UniqueConstraintViolationException) {
            return response()->json(['message' => 'This passkey is already registered.'], 409);
        }

        return response()->json([
            'message' => 'Face Login registered successfully.',
            'data' => [
                'passkey' => $this->serializePasskey($passkey),
            ],
        ], 201);
    }

    public function loginOptions(Request $request): JsonResponse
    {
        $email = $request->input('email');
        if (is_string($email)) {
            $request->merge(['email' => strtolower(trim($email))]);
        }

        $data = $request->validate([
            'email' => ['nullable', 'string', 'email', 'max:255'],
            'role' => ['sometimes', 'string', Rule::in([User::ROLE_STUDENT, User::ROLE_TEACHER])],
        ]);

        $allowIds = [];
        if (! empty($data['email'])) {
            $user = User::query()->where('email', $data['email'])->first();
            if ($user) {
                $allowIds = $user->passkeys()
                    ->pluck('credential_id')
                    ->map(fn (string $id) => $this->base64UrlDecode($id))
                    ->filter()
                    ->values()
                    ->all();
            }
        }

        $webAuthn = $this->makeWebAuthn($request);
        $args = $webAuthn->getGetArgs($allowIds, 60, false, false, false, false, true, 'preferred');
        unset($args->publicKey->extensions);

        $challengeToken = Str::random(48);
        $challengeBin = $webAuthn->getChallenge()->getBinaryString();
        $ttl = max(60, (int) config('webauthn.challenge_ttl_seconds', 300));

        Cache::put(
            $this->challengeCacheKey('login', $challengeToken),
            [
                'challenge' => base64_encode($challengeBin),
                'rp_id' => $this->resolveRpId($request),
                'role' => $data['role'] ?? null,
                'expires_at' => now()->addSeconds($ttl)->timestamp,
            ],
            now()->addSeconds($ttl)
        );

        return response()->json([
            'data' => [
                'challenge_token' => $challengeToken,
                'publicKey' => $args->publicKey,
            ],
        ]);
    }

    public function loginVerify(Request $request): JsonResponse
    {
        $data = $request->validate([
            'challenge_token' => ['required', 'string', 'max:128'],
            'role' => ['sometimes', 'string', Rule::in([User::ROLE_STUDENT, User::ROLE_TEACHER])],
            'credential' => ['required', 'array'],
            'credential.id' => ['required', 'string', 'max:1024'],
            'credential.rawId' => ['nullable', 'string', 'max:1024'],
            'credential.response' => ['required', 'array'],
            'credential.response.clientDataJSON' => ['required', 'string'],
            'credential.response.authenticatorData' => ['required', 'string'],
            'credential.response.signature' => ['required', 'string'],
            'credential.response.userHandle' => ['nullable', 'string', 'max:256'],
        ]);

        $pending = Cache::pull($this->challengeCacheKey('login', $data['challenge_token']));
        if (! is_array($pending) || ($pending['expires_at'] ?? 0) < now()->timestamp) {
            throw ValidationException::withMessages([
                'passkey' => ['Your biometric sign-in challenge expired. Please try again.'],
            ]);
        }

        $rawIdB64 = $data['credential']['rawId'] ?? $data['credential']['id'];
        $rawIdBin = $this->base64UrlDecode($rawIdB64);
        $clientDataJSON = $this->base64UrlDecode($data['credential']['response']['clientDataJSON']);
        $authenticatorData = $this->base64UrlDecode($data['credential']['response']['authenticatorData']);
        $signature = $this->base64UrlDecode($data['credential']['response']['signature']);
        $challengeBin = base64_decode((string) $pending['challenge'], true);

        if ($rawIdBin === false || $clientDataJSON === false || $authenticatorData === false || $signature === false || $challengeBin === false) {
            throw ValidationException::withMessages([
                'passkey' => ['Invalid passkey assertion payload.'],
            ]);
        }

        $credentialHash = hash('sha256', $rawIdBin);
        $passkey = Passkey::query()->where('credential_id_hash', $credentialHash)->with('user')->first();

        if (! $passkey || ! $passkey->user) {
            throw ValidationException::withMessages([
                'passkey' => ['No LearnMate AI account matches this Face Login. Please sign in with email and password.'],
            ]);
        }

        // Verify userHandle if provided by the authenticator
        if (! empty($data['credential']['response']['userHandle'])) {
            $userHandle = $this->base64UrlDecode($data['credential']['response']['userHandle']);
            if ($userHandle !== false && $userHandle !== (string) $passkey->user_id) {
                throw ValidationException::withMessages([
                    'passkey' => ['Passkey account verification failed.'],
                ]);
            }
        }

        try {
            $webAuthn = $this->makeWebAuthn($request, $pending['rp_id'] ?? null);
            $ok = $webAuthn->processGet(
                $clientDataJSON,
                $authenticatorData,
                $signature,
                $passkey->public_key,
                $challengeBin,
                $passkey->sign_count > 0 ? $passkey->sign_count : null,
                false,
                true
            );
        } catch (WebAuthnException) {
            throw ValidationException::withMessages([
                'passkey' => ['Biometric verification failed. Please try again or use your password.'],
            ]);
        }

        if (! $ok) {
            throw ValidationException::withMessages([
                'passkey' => ['Biometric verification failed. Please try again or use your password.'],
            ]);
        }

        $expectedRole = $data['role'] ?? $pending['role'] ?? null;
        $user = $passkey->user;
        if ($expectedRole && ($user->role ?? User::ROLE_STUDENT) !== $expectedRole) {
            throw ValidationException::withMessages([
                'passkey' => ['This passkey belongs to a different portal account.'],
            ]);
        }

        $newCount = $webAuthn->getSignatureCounter();
        $passkey->forceFill([
            'sign_count' => $newCount !== null ? max($passkey->sign_count, (int) $newCount) : $passkey->sign_count,
            'last_used_at' => now(),
        ])->save();

        Auth::guard('web')->login($user, true);
        if ($request->hasSession()) {
            $request->session()->regenerate();
        }

        return response()->json([
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'role' => $user->role ?? User::ROLE_STUDENT,
                'email_verified_at' => $user->email_verified_at,
            ],
        ]);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $data = $request->validate([
            'device_name' => ['required', 'string', 'min:1', 'max:80'],
        ]);

        $passkey = $request->user()->passkeys()->find($id);
        if (! $passkey) {
            return response()->json(['message' => 'Passkey not found.'], 404);
        }

        $passkey->update(['device_name' => trim($data['device_name'])]);

        return response()->json([
            'message' => 'Device renamed.',
            'data' => [
                'passkey' => $this->serializePasskey($passkey->fresh()),
            ],
        ]);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        $this->verifyReauthentication($request, $user);

        $passkey = $user->passkeys()->find($id);
        if (! $passkey) {
            return response()->json(['message' => 'Passkey not found.'], 404);
        }

        $passkey->delete();

        return response()->json([
            'message' => 'Passkey removed.',
        ]);
    }

    private function verifyReauthentication(Request $request, User $user): void
    {
        if ($user->password !== null) {
            $data = $request->validate([
                'password' => ['required', 'string', 'max:128'],
            ]);

            if (! Hash::check($data['password'], $user->password)) {
                throw ValidationException::withMessages([
                    'password' => ['Incorrect password. Please confirm your account password to continue.'],
                ]);
            }

            return;
        }

        $data = $request->validate([
            'confirm_email' => ['required', 'string', 'email', 'max:255'],
        ]);

        if (strtolower(trim($data['confirm_email'])) !== strtolower($user->email)) {
            throw ValidationException::withMessages([
                'confirm_email' => ['Email confirmation does not match your account.'],
            ]);
        }
    }

    private function makeWebAuthn(Request $request, ?string $forcedRpId = null): WebAuthn
    {
        $rpName = (string) config('webauthn.rp_name', 'LearnMate AI');
        $rpId = $forcedRpId ?: $this->resolveRpId($request);

        return new WebAuthn($rpName, $rpId, null, true);
    }

    private function resolveRpId(Request $request): string
    {
        $configured = config('webauthn.rp_id');
        if (is_string($configured) && trim($configured) !== '') {
            return trim($configured);
        }

        $origin = $request->headers->get('origin');
        if (is_string($origin) && $origin !== '') {
            $originHost = parse_url($origin, PHP_URL_HOST);
            if (is_string($originHost) && $originHost !== '') {
                return $originHost === '127.0.0.1' ? 'localhost' : $originHost;
            }
        }

        $host = $request->getHost();

        return $host === '127.0.0.1' ? 'localhost' : $host;
    }

    private function challengeCacheKey(string $kind, string $token): string
    {
        return "webauthn:{$kind}:{$token}";
    }

    private function base64UrlEncode(string $binary): string
    {
        return rtrim(strtr(base64_encode($binary), '+/', '-_'), '=');
    }

    private function base64UrlDecode(string $value): string|false
    {
        $remainder = strlen($value) % 4;
        if ($remainder) {
            $value .= str_repeat('=', 4 - $remainder);
        }

        return base64_decode(strtr($value, '-_', '+/'), true);
    }

    private function inferDeviceName(?string $userAgent): string
    {
        $ua = strtolower((string) $userAgent);
        if (str_contains($ua, 'iphone')) return 'iPhone Face ID';
        if (str_contains($ua, 'ipad')) return 'iPad Face ID';
        if (str_contains($ua, 'macintosh') || str_contains($ua, 'mac os')) return 'Mac Biometric';
        if (str_contains($ua, 'windows')) return 'Windows Hello Face';
        if (str_contains($ua, 'android')) return 'Android Face Unlock';

        return 'Face Login Device';
    }

    private function serializePasskey(Passkey $passkey): array
    {
        return [
            'id' => $passkey->id,
            'device_name' => $passkey->device_name,
            'transports' => $passkey->transports ?? [],
            'created_at' => $passkey->created_at?->toIso8601String(),
            'last_used_at' => $passkey->last_used_at?->toIso8601String(),
        ];
    }
}
