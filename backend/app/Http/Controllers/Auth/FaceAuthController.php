<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Models\UserFaceProfile;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class FaceAuthController extends Controller
{
    public const ENCRYPTION_VERSION = 'aes-256-laravel-v1';
    public const EMBEDDING_DIM = 128;
    public const MAX_EUCLIDEAN_DISTANCE = 0.48;
    public const MIN_COSINE_SIMILARITY = 0.88;
    public const MAX_FAILED_ATTEMPTS = 5;
    public const LOCKOUT_SECONDS = 900; // 15 minutes

    public function status(Request $request): JsonResponse
    {
        $user = $request->user();
        $profile = $user->faceProfile()->first();

        return response()->json([
            'data' => [
                'registered' => $profile !== null,
                'has_password' => $user->password !== null,
                'encryption_version' => $profile?->encryption_version,
                'consented_at' => $profile?->consented_at?->toIso8601String(),
                'created_at' => $profile?->created_at?->toIso8601String(),
                'updated_at' => $profile?->updated_at?->toIso8601String(),
            ],
        ]);
    }

    public function registerChallenge(Request $request): JsonResponse
    {
        $user = $request->user();
        $token = Str::random(48);
        $steps = $this->generateLivenessSteps();
        $ttl = 300;

        Cache::put(
            "face_reg:{$token}",
            [
                'user_id' => $user->id,
                'liveness_steps' => $steps,
                'expires_at' => now()->addSeconds($ttl)->timestamp,
            ],
            now()->addSeconds($ttl)
        );

        return response()->json([
            'data' => [
                'challenge_token' => $token,
                'liveness_steps' => $steps,
                'expires_in' => $ttl,
            ],
        ]);
    }

    public function register(Request $request): JsonResponse
    {
        $data = $request->validate([
            'challenge_token' => ['required', 'string', 'max:128'],
            'consent' => ['required', 'accepted'],
            'embedding' => ['required', 'array', 'size:'.self::EMBEDDING_DIM],
            'embedding.*' => ['required', 'numeric', 'between:-2,2'],
            'liveness' => ['required', 'array'],
            'liveness.passed' => ['required', 'boolean'],
            'liveness.completed_steps' => ['required', 'array', 'min:1'],
            'liveness.completed_steps.*' => ['required', 'string', Rule::in(['blink', 'turn_left', 'turn_right'])],
        ]);

        $user = $request->user();
        $pending = Cache::pull("face_reg:{$data['challenge_token']}");

        if (! is_array($pending) || ($pending['user_id'] ?? null) !== $user->id) {
            throw ValidationException::withMessages([
                'challenge' => ['Your face registration session expired or is invalid. Please try again.'],
            ]);
        }

        if (($pending['expires_at'] ?? 0) < now()->timestamp) {
            throw ValidationException::withMessages([
                'challenge' => ['Your face registration challenge expired. Please restart the scan.'],
            ]);
        }

        if (! $data['liveness']['passed'] || $data['liveness']['completed_steps'] !== $pending['liveness_steps']) {
            throw ValidationException::withMessages([
                'liveness' => ['Liveness verification was incomplete. Please complete the on-screen head/blink prompts.'],
            ]);
        }

        $normalized = $this->normalizeEmbedding($data['embedding']);
        if ($normalized === null) {
            throw ValidationException::withMessages([
                'embedding' => ['Invalid facial embedding quality. Please ensure good lighting and try again.'],
            ]);
        }

        $encrypted = Crypt::encryptString(json_encode($normalized, JSON_THROW_ON_ERROR));

        $profile = UserFaceProfile::query()->updateOrCreate(
            ['user_id' => $user->id],
            [
                'encrypted_template' => $encrypted,
                'encryption_version' => self::ENCRYPTION_VERSION,
                'consented_at' => now(),
            ]
        );

        return response()->json([
            'message' => 'Face Recognition Login registered successfully.',
            'data' => [
                'registered' => true,
                'has_password' => $user->password !== null,
                'encryption_version' => $profile->encryption_version,
                'consented_at' => $profile->consented_at?->toIso8601String(),
                'created_at' => $profile->created_at?->toIso8601String(),
                'updated_at' => $profile->updated_at?->toIso8601String(),
            ],
        ], 201);
    }

    public function destroy(Request $request): JsonResponse
    {
        $user = $request->user();
        $this->verifyReauthentication($request, $user);

        $deleted = $user->faceProfile()->delete();
        if (! $deleted) {
            return response()->json(['message' => 'No registered face profile found.'], 404);
        }

        return response()->json([
            'message' => 'Registered facial data permanently removed.',
            'data' => [
                'registered' => false,
                'has_password' => $user->password !== null,
                'consented_at' => null,
                'created_at' => null,
                'updated_at' => null,
            ],
        ]);
    }

    public function loginChallenge(Request $request): JsonResponse
    {
        $email = $request->input('email');
        if (is_string($email)) {
            $request->merge(['email' => strtolower(trim($email))]);
        }

        $data = $request->validate([
            'email' => ['required', 'string', 'email', 'max:255'],
            'role' => ['sometimes', 'string', Rule::in([User::ROLE_STUDENT, User::ROLE_TEACHER])],
        ]);

        $emailHash = hash('sha256', $data['email']);
        $this->ensureNotLockedOut($emailHash);

        $user = User::query()->where('email', $data['email'])->with('faceProfile')->first();
        if (! $user || ! $user->faceProfile) {
            throw ValidationException::withMessages([
                'email' => ['Face Recognition is not registered for this email. Sign in with your password or enable Face Login in Profile Settings.'],
            ]);
        }

        if (isset($data['role']) && ($user->role ?? User::ROLE_STUDENT) !== $data['role']) {
            throw ValidationException::withMessages([
                'email' => ['This account belongs to a different portal. Please use the matching sign-in page.'],
            ]);
        }

        $token = Str::random(48);
        $steps = $this->generateLivenessSteps();
        $ttl = 180;

        Cache::put(
            "face_login:{$token}",
            [
                'user_id' => $user->id,
                'email' => $user->email,
                'email_hash' => $emailHash,
                'role' => $data['role'] ?? null,
                'liveness_steps' => $steps,
                'expires_at' => now()->addSeconds($ttl)->timestamp,
            ],
            now()->addSeconds($ttl)
        );

        return response()->json([
            'data' => [
                'challenge_token' => $token,
                'liveness_steps' => $steps,
                'expires_in' => $ttl,
            ],
        ]);
    }

    public function loginVerify(Request $request): JsonResponse
    {
        $email = $request->input('email');
        if (is_string($email)) {
            $request->merge(['email' => strtolower(trim($email))]);
        }

        $data = $request->validate([
            'challenge_token' => ['required', 'string', 'max:128'],
            'email' => ['required', 'string', 'email', 'max:255'],
            'role' => ['sometimes', 'string', Rule::in([User::ROLE_STUDENT, User::ROLE_TEACHER])],
            'embedding' => ['required', 'array', 'size:'.self::EMBEDDING_DIM],
            'embedding.*' => ['required', 'numeric', 'between:-2,2'],
            'liveness' => ['required', 'array'],
            'liveness.passed' => ['required', 'boolean'],
            'liveness.completed_steps' => ['required', 'array', 'min:1'],
            'liveness.completed_steps.*' => ['required', 'string', Rule::in(['blink', 'turn_left', 'turn_right'])],
        ]);

        $emailHash = hash('sha256', $data['email']);
        $this->ensureNotLockedOut($emailHash);

        $pending = Cache::pull("face_login:{$data['challenge_token']}");
        if (! is_array($pending) || ($pending['email'] ?? null) !== $data['email']) {
            throw ValidationException::withMessages([
                'face' => ['Your face verification challenge expired or is invalid. Please try again.'],
            ]);
        }

        if (($pending['expires_at'] ?? 0) < now()->timestamp) {
            throw ValidationException::withMessages([
                'face' => ['Your face verification challenge has expired. Please scan again.'],
            ]);
        }

        if (! $data['liveness']['passed'] || $data['liveness']['completed_steps'] !== $pending['liveness_steps']) {
            $this->recordFailedAttempt($emailHash);
            throw ValidationException::withMessages([
                'liveness' => ['Liveness check failed. Please follow the live prompts in good lighting.'],
            ]);
        }

        $liveEmbedding = $this->normalizeEmbedding($data['embedding']);
        if ($liveEmbedding === null) {
            $this->recordFailedAttempt($emailHash);
            throw ValidationException::withMessages([
                'face' => ['Could not read a clear facial signature. Please center your face in good lighting.'],
            ]);
        }

        $user = User::query()->with('faceProfile')->find($pending['user_id']);
        if (! $user || ! $user->faceProfile) {
            throw ValidationException::withMessages([
                'face' => ['Face profile not found for this account.'],
            ]);
        }

        try {
            $stored = json_decode(Crypt::decryptString($user->faceProfile->encrypted_template), true, 512, JSON_THROW_ON_ERROR);
        } catch (\Throwable) {
            throw ValidationException::withMessages([
                'face' => ['Stored biometric template could not be verified. Please re-register your face or use your password.'],
            ]);
        }

        $storedEmbedding = is_array($stored) ? $this->normalizeEmbedding($stored) : null;
        if ($storedEmbedding === null) {
            throw ValidationException::withMessages([
                'face' => ['Stored biometric template is invalid. Please re-register your face.'],
            ]);
        }

        $distance = $this->euclideanDistance($liveEmbedding, $storedEmbedding);
        $cosine = $this->cosineSimilarity($liveEmbedding, $storedEmbedding);

        if ($distance > self::MAX_EUCLIDEAN_DISTANCE || $cosine < self::MIN_COSINE_SIMILARITY) {
            $locked = $this->recordFailedAttempt($emailHash);
            if ($locked) {
                return response()->json([
                    'message' => 'Too many failed face verification attempts. Face Login is temporarily locked for 15 minutes; please use your password.',
                ], 429);
            }

            throw ValidationException::withMessages([
                'face' => ['Face did not match the registered profile. Please try again in good lighting or sign in with your password.'],
            ]);
        }

        $expectedRole = $data['role'] ?? $pending['role'] ?? null;
        if ($expectedRole && ($user->role ?? User::ROLE_STUDENT) !== $expectedRole) {
            throw ValidationException::withMessages([
                'face' => ['This account belongs to a different portal.'],
            ]);
        }

        $this->clearFailedAttempts($emailHash);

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

    private function generateLivenessSteps(): array
    {
        $turns = ['turn_left', 'turn_right'];
        $second = $turns[random_int(0, 1)];

        return ['blink', $second];
    }

    private function normalizeEmbedding(array $values): ?array
    {
        if (count($values) !== self::EMBEDDING_DIM) {
            return null;
        }

        $floats = [];
        $normSq = 0.0;
        foreach ($values as $v) {
            if (! is_numeric($v)) {
                return null;
            }
            $f = (float) $v;
            if (! is_finite($f)) {
                return null;
            }
            $floats[] = $f;
            $normSq += $f * $f;
        }

        $norm = sqrt($normSq);
        if ($norm < 0.001) {
            return null;
        }

        return array_map(fn (float $f) => $f / $norm, $floats);
    }

    private function euclideanDistance(array $a, array $b): float
    {
        $sum = 0.0;
        for ($i = 0; $i < self::EMBEDDING_DIM; $i++) {
            $diff = $a[$i] - $b[$i];
            $sum += $diff * $diff;
        }

        return sqrt($sum);
    }

    private function cosineSimilarity(array $a, array $b): float
    {
        $dot = 0.0;
        for ($i = 0; $i < self::EMBEDDING_DIM; $i++) {
            $dot += $a[$i] * $b[$i];
        }

        return $dot;
    }

    private function ensureNotLockedOut(string $emailHash): void
    {
        $lockedUntil = Cache::get("face_lockout:{$emailHash}");
        if (is_int($lockedUntil) && $lockedUntil > now()->timestamp) {
            $mins = max(1, (int) ceil(($lockedUntil - now()->timestamp) / 60));
            abort(429, "Too many failed face verification attempts. Try again in {$mins} minute(s) or sign in with your password.");
        }
    }

    private function recordFailedAttempt(string $emailHash): bool
    {
        $key = "face_attempts:{$emailHash}";
        $attempts = (int) Cache::get($key, 0) + 1;
        Cache::put($key, $attempts, now()->addSeconds(self::LOCKOUT_SECONDS));

        if ($attempts >= self::MAX_FAILED_ATTEMPTS) {
            Cache::put("face_lockout:{$emailHash}", now()->addSeconds(self::LOCKOUT_SECONDS)->timestamp, now()->addSeconds(self::LOCKOUT_SECONDS));
            Cache::forget($key);

            return true;
        }

        return false;
    }

    private function clearFailedAttempts(string $emailHash): void
    {
        Cache::forget("face_attempts:{$emailHash}");
        Cache::forget("face_lockout:{$emailHash}");
    }

    private function verifyReauthentication(Request $request, User $user): void
    {
        if ($user->password !== null) {
            $data = $request->validate([
                'password' => ['required', 'string', 'max:128'],
            ]);

            if (! Hash::check($data['password'], $user->password)) {
                throw ValidationException::withMessages([
                    'password' => ['Incorrect password. Please confirm your current password to delete facial data.'],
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
}
