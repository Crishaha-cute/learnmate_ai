<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Services\NotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

class TeacherProfileController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        return response()->json([
            'profile' => $this->serializeProfile($request->user()),
        ]);
    }

    public function update(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:80'],
            'display_name' => ['nullable', 'string', 'max:80'],
            'professional_title' => ['nullable', 'string', 'max:120'],
            'bio' => ['nullable', 'string', 'max:1000'],
        ]);

        $user = $request->user();
        $user->forceFill([
            'name' => trim($data['name']),
            'display_name' => isset($data['display_name']) && trim($data['display_name']) !== '' ? trim($data['display_name']) : null,
            'professional_title' => isset($data['professional_title']) && trim($data['professional_title']) !== '' ? trim($data['professional_title']) : null,
            'bio' => isset($data['bio']) && trim($data['bio']) !== '' ? trim($data['bio']) : null,
        ])->save();

        return response()->json([
            'message' => 'Profile updated successfully.',
            'profile' => $this->serializeProfile($user),
        ]);
    }

    public function avatar(Request $request): Response
    {
        $user = $request->user();
        if (! $user->avatar_path || ! Storage::disk('local')->exists($user->avatar_path)) {
            return response()->json(['message' => 'Profile picture not found.'], 404);
        }

        return Storage::disk('local')->response($user->avatar_path, null, [
            'Cache-Control' => 'private, no-store',
        ]);
    }

    public function uploadAvatar(Request $request): JsonResponse
    {
        $request->validate([
            'avatar' => ['required', 'file', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
        ]);

        $user = $request->user();
        $oldPath = $user->avatar_path;
        $newPath = Storage::disk('local')->putFile("avatars/teachers/{$user->id}", $request->file('avatar'));

        if (! $newPath) {
            return response()->json(['message' => 'Could not store profile picture.'], 500);
        }

        $user->forceFill(['avatar_path' => $newPath])->save();

        if ($oldPath && $oldPath !== $newPath && Storage::disk('local')->exists($oldPath)) {
            Storage::disk('local')->delete($oldPath);
        }

        return response()->json([
            'message' => 'Profile picture updated.',
            'profile' => $this->serializeProfile($user),
        ]);
    }

    public function deleteAvatar(Request $request): JsonResponse
    {
        $user = $request->user();
        $oldPath = $user->avatar_path;

        $user->forceFill(['avatar_path' => null])->save();

        if ($oldPath && Storage::disk('local')->exists($oldPath)) {
            Storage::disk('local')->delete($oldPath);
        }

        return response()->json([
            'message' => 'Profile picture removed.',
            'profile' => $this->serializeProfile($user),
        ]);
    }

    public function updateEmail(Request $request): JsonResponse
    {
        $email = $request->input('email');
        if (is_string($email)) {
            $request->merge(['email' => strtolower(trim($email))]);
        }

        $user = $request->user();
        $rules = [
            'email' => ['required', 'string', 'email', 'max:255', Rule::unique('users', 'email')->ignore($user->id)],
        ];
        if ($user->password !== null) {
            $rules['current_password'] = ['required', 'string', $this->passwordByteLimit(...)];
        }

        $data = $request->validate($rules);

        if ($user->password !== null && ! Hash::check($data['current_password'], $user->password)) {
            throw ValidationException::withMessages([
                'current_password' => ['The current password is incorrect.'],
            ]);
        }

        if ($data['email'] === $user->email) {
            return response()->json([
                'message' => 'Email address is unchanged.',
                'profile' => $this->serializeProfile($user),
            ]);
        }

        $user->forceFill([
            'email' => $data['email'],
            'email_verified_at' => null,
        ])->save();

        try {
            $user->sendEmailVerificationNotification();
        } catch (\Throwable) {
            report(new \RuntimeException('Email change verification mail delivery failed.'));
        }

        return response()->json([
            'message' => 'Email updated. Please verify your new email address.',
            'profile' => $this->serializeProfile($user),
        ]);
    }

    public function updatePassword(Request $request, NotificationService $notifications): JsonResponse
    {
        $user = $request->user();
        $rules = [
            'password' => ['required', 'string', $this->passwordByteLimit(...), 'confirmed', Password::min(8)->mixedCase()->numbers()],
        ];
        if ($user->password !== null) {
            $rules['current_password'] = ['required', 'string', $this->passwordByteLimit(...)];
        }

        $data = $request->validate($rules);

        if ($user->password !== null && ! Hash::check($data['current_password'], $user->password)) {
            throw ValidationException::withMessages([
                'current_password' => ['The current password is incorrect.'],
            ]);
        }

        $user->forceFill([
            'password' => Hash::make($data['password']),
            'remember_token' => Str::random(60),
        ])->save();

        $notifications->notifyPasswordChanged($user);

        return response()->json([
            'message' => 'Password updated successfully.',
        ]);
    }

    private function serializeProfile(User $user): array
    {
        return [
            'id' => $user->id,
            'name' => $user->name,
            'display_name' => $user->display_name,
            'email' => $user->email,
            'role' => $user->role ?? User::ROLE_TEACHER,
            'professional_title' => $user->professional_title,
            'bio' => $user->bio,
            'avatar_url' => $user->avatar_path
                ? '/api/teacher/profile/avatar?v='.($user->updated_at?->timestamp ?? time())
                : null,
            'has_password' => $user->password !== null,
            'email_verified_at' => $user->email_verified_at,
            'created_at' => $user->created_at,
        ];
    }

    private function passwordByteLimit(string $attribute, mixed $value, \Closure $fail): void
    {
        if (is_string($value) && strlen($value) > 72) {
            $fail('The password must not exceed 72 bytes.');
        }
    }
}
