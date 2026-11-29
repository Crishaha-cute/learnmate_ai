<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

class SessionController extends Controller
{
    public function register(Request $request): JsonResponse
    {
        $email = $request->input('email');
        if (is_string($email)) {
            $request->merge(['email' => strtolower(trim($email))]);
        }
        $data = $request->validate([
            'name' => ['required', 'string', 'max:80'],
            'email' => ['required', 'string', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'string', $this->passwordByteLimit(...), 'confirmed', Password::min(8)->mixedCase()->numbers()],
            'role' => ['sometimes', 'string', Rule::in([User::ROLE_STUDENT, User::ROLE_TEACHER])],
        ]);

        try {
            $user = new User([
                'name' => trim($data['name']),
                'email' => $data['email'],
                'password' => Hash::make($data['password']),
            ]);
            $user->role = $data['role'] ?? User::ROLE_STUDENT;
            $user->save();
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['email' => ['The email has already been taken.']]);
        }
        Auth::guard('web')->login($user);
        $request->session()->regenerate();

        try { $user->sendEmailVerificationNotification(); }
        catch (\Throwable) { report(new \RuntimeException('Registration verification mail delivery failed.')); }

        return response()->json(['user' => $this->serializeUser($user)], 201);
    }

    public function login(Request $request): JsonResponse
    {
        $email = $request->input('email');
        if (is_string($email)) {
            $request->merge(['email' => strtolower(trim($email))]);
        }
        $data = $request->validate([
            'email' => ['required', 'string', 'email', 'max:255'],
            'password' => ['required', 'string', $this->passwordByteLimit(...)],
            'remember' => ['sometimes', 'boolean'],
            'role' => ['sometimes', 'string', Rule::in([User::ROLE_STUDENT, User::ROLE_TEACHER])],
        ]);

        if (! Auth::guard('web')->attempt(['email' => $data['email'], 'password' => $data['password']], $data['remember'] ?? false)) {
            throw ValidationException::withMessages(['email' => ['The email or password is incorrect.']]);
        }

        $user = $request->user();
        if (isset($data['role']) && ($user->role ?? User::ROLE_STUDENT) !== $data['role']) {
            Auth::guard('web')->logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();
            throw ValidationException::withMessages(['email' => ['The email or password is incorrect.']]);
        }

        $request->session()->regenerate();

        return response()->json(['user' => $this->serializeUser($user)]);
    }

    public function logout(Request $request): Response
    {
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->noContent();
    }

    private function serializeUser(User $user): array
    {
        return [
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'role' => $user->role ?? User::ROLE_STUDENT,
            'email_verified_at' => $user->email_verified_at,
        ];
    }

    private function passwordByteLimit(string $attribute, mixed $value, \Closure $fail): void
    {
        // Bcrypt only handles 72 bytes; reject longer UTF-8 inputs rather than truncate.
        if (is_string($value) && strlen($value) > 72) {
            $fail('The password must not exceed 72 bytes.');
        }
    }
}
