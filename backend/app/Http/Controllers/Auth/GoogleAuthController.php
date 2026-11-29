<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Laravel\Socialite\Facades\Socialite;

class GoogleAuthController extends Controller
{
    public function redirect(Request $request): RedirectResponse
    {
        $role = $request->query('role') === User::ROLE_TEACHER ? User::ROLE_TEACHER : User::ROLE_STUDENT;
        $errorRoute = $role === User::ROLE_TEACHER ? '/teacher/login' : '/login';

        if (! $this->isConfigured()) {
            return redirect()->away($this->frontendUrl($errorRoute.'?oauth_error=not_configured'));
        }

        $request->session()->put('google_auth_role', $role);

        return Socialite::driver('google')->redirect();
    }

    public function callback(Request $request): RedirectResponse
    {
        $portalRole = $request->session()->pull('google_auth_role', User::ROLE_STUDENT) === User::ROLE_TEACHER
            ? User::ROLE_TEACHER
            : User::ROLE_STUDENT;
        $errorRoute = $portalRole === User::ROLE_TEACHER ? '/teacher/login' : '/login';

        if (! $this->isConfigured()) {
            return redirect()->away($this->frontendUrl($errorRoute.'?oauth_error=not_configured'));
        }

        if ($request->filled('error')) {
            return redirect()->away($this->frontendUrl($errorRoute.'?oauth_error=cancelled'));
        }

        try {
            $googleUser = Socialite::driver('google')->user();
        } catch (\Throwable) {
            return redirect()->away($this->frontendUrl($errorRoute.'?oauth_error=failed'));
        }

        $googleId = trim((string) $googleUser->getId());
        $email = strtolower(trim((string) $googleUser->getEmail()));
        $raw = method_exists($googleUser, 'getRaw') ? $googleUser->getRaw() : ($googleUser->user ?? []);
        $emailVerified = ($raw['email_verified'] ?? true) === true;

        if ($googleId === '' || $email === '') {
            return redirect()->away($this->frontendUrl($errorRoute.'?oauth_error=missing_email'));
        }

        if (! $emailVerified) {
            return redirect()->away($this->frontendUrl($errorRoute.'?oauth_error=unverified_email'));
        }

        $name = trim((string) ($googleUser->getName() ?: $googleUser->getNickname() ?: 'Learner'));
        $safeName = mb_substr($name !== '' ? $name : 'Learner', 0, 80);

        $user = User::where('google_id', $googleId)->first();

        if (! $user) {
            $user = User::where('email', $email)->first();

            if ($user) {
                if ($portalRole === User::ROLE_TEACHER && ! $user->isTeacher()) {
                    return redirect()->away($this->frontendUrl('/teacher/login?oauth_error=wrong_role'));
                }
                $user->google_id = $googleId;
                if (! $user->email_verified_at) {
                    $user->email_verified_at = now();
                }
                $user->save();
            } else {
                $user = new User([
                    'name' => $safeName,
                    'email' => $email,
                    'google_id' => $googleId,
                    'password' => null,
                ]);
                $user->role = $portalRole;
                $user->email_verified_at = now();
                $user->save();
            }
        } else {
            if ($portalRole === User::ROLE_TEACHER && ! $user->isTeacher()) {
                return redirect()->away($this->frontendUrl('/teacher/login?oauth_error=wrong_role'));
            }
            if (! $user->email_verified_at) {
                $user->forceFill(['email_verified_at' => now()])->save();
            }
        }

        Auth::guard('web')->login($user, true);
        $request->session()->regenerate();

        return redirect()->away($this->frontendUrl($user->isTeacher() ? '/teacher/dashboard' : '/dashboard'));
    }

    private function isConfigured(): bool
    {
        return filled(config('services.google.client_id'))
            && filled(config('services.google.client_secret'))
            && filled(config('services.google.redirect'));
    }

    private function frontendUrl(string $path): string
    {
        $base = rtrim((string) env('FRONTEND_URL', 'http://localhost:5173'), '/');

        return $base . '/' . ltrim($path, '/');
    }
}
