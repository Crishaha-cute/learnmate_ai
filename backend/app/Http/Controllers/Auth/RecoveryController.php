<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Services\NotificationService;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Foundation\Auth\EmailVerificationRequest;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password as PasswordRule;
use Illuminate\Validation\ValidationException;

class RecoveryController extends Controller
{
    public function forgot(Request $request)
    {
        $data = $request->validate(['email' => ['required', 'email', 'max:255']]);
        try { Password::sendResetLink(['email' => strtolower(trim($data['email']))]); }
        catch (\Throwable) { report(new \RuntimeException('Password recovery mail delivery failed. Check mail configuration.')); }
        // Identical response for unknown accounts, broker throttling, and delivery failures.
        return response()->json(['message' => in_array(config('mail.default'), ['log', 'array'], true)
            ? 'If an account matches, a reset link was generated. Email delivery requires SMTP configuration.'
            : 'If an account matches, a password-reset link will be sent.']);
    }

    public function reset(Request $request, NotificationService $notifications)
    {
        $data = $request->validate([
            'email' => ['required', 'email'], 'token' => ['required', 'string', 'max:255'],
            'password' => ['required', 'string', 'confirmed', PasswordRule::min(8)->mixedCase()->numbers(), function ($attribute, $value, $fail) { if (strlen($value) > 72) $fail('Use a password of at most 72 bytes.'); }],
        ]);
        $status = Password::reset(['email' => strtolower(trim($data['email'])), ...array_intersect_key($data, array_flip(['token', 'password', 'password_confirmation'])), 'password_confirmation' => $request->input('password_confirmation')], function ($user, $password) use ($notifications) {
            $user->forceFill(['password' => Hash::make($password), 'remember_token' => Str::random(60)])->save();
            DB::table('sessions')->where('user_id', $user->id)->delete();
            $notifications->notifyPasswordChanged($user);
            event(new PasswordReset($user));
        });
        if ($status !== Password::PASSWORD_RESET) throw ValidationException::withMessages(['token' => 'This reset link is invalid or expired. Request another link.']);
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();
        return response()->json(['message' => 'Password updated. Sign in with your new password.']);
    }

    public function resend(Request $request)
    {
        if ($request->user()->hasVerifiedEmail()) return response()->json(['message' => 'Email is already verified.']);
        if (! $request->user()->hasVerifiedEmail()) {
            try { $request->user()->sendEmailVerificationNotification(); }
            catch (\Throwable) { throw ValidationException::withMessages(['email' => 'Verification email could not be sent. Please try again later.']); }
        }
        return response()->json(['message' => in_array(config('mail.default'), ['log', 'array'], true)
            ? 'Verification link generated. Email delivery requires SMTP configuration.'
            : 'Verification email requested. Check your inbox.']);
    }

    public function verify(EmailVerificationRequest $request)
    {
        $request->fulfill();
        return response()->json(['message' => 'Email verified.']);
    }
}
