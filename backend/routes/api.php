<?php

use App\Http\Controllers\ActivityCalendarController;
use App\Http\Controllers\AiLearningController;
use App\Http\Controllers\ClassroomMaterialController;
use App\Http\Controllers\GeneratedQuizSessionController;
use App\Http\Controllers\RewardController;
use App\Http\Controllers\Auth\PasskeyController;
use App\Http\Controllers\Auth\RecoveryController;
use App\Http\Controllers\FlashcardController;
use App\Http\Controllers\GlobalLeaderboardController;
use App\Http\Controllers\LearningCompletionController;
use App\Http\Controllers\LearningContinuationController;
use App\Http\Controllers\NotificationController;
use App\Http\Controllers\PetAccessoryController;
use App\Http\Controllers\PetController;
use App\Http\Controllers\StudentAssignedQuizController;
use App\Http\Controllers\StudentClassroomController;
use App\Http\Controllers\StudyMaterialController;
use App\Http\Controllers\SubjectController;
use App\Http\Controllers\TeacherClassroomController;
use App\Http\Controllers\TeacherDashboardController;
use App\Http\Controllers\TeacherPerformanceController;
use App\Http\Controllers\TeacherProfileController;
use App\Http\Controllers\TeacherQuizController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::post('/passkeys/login/options', [PasskeyController::class, 'loginOptions'])->middleware('throttle:20,1');
Route::post('/passkeys/login/verify', [PasskeyController::class, 'loginVerify'])->middleware('throttle:15,1');

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/passkeys', [PasskeyController::class, 'index']);
    Route::post('/passkeys/register/options', [PasskeyController::class, 'registerOptions'])->middleware('throttle:10,1');
    Route::post('/passkeys/register/verify', [PasskeyController::class, 'registerVerify'])->middleware('throttle:10,1');
    Route::patch('/passkeys/{id}', [PasskeyController::class, 'update'])->whereNumber('id')->middleware('throttle:20,1');
    Route::delete('/passkeys/{id}', [PasskeyController::class, 'destroy'])->whereNumber('id')->middleware('throttle:10,1');
    Route::post('/email/verification-notification', [RecoveryController::class, 'resend'])->middleware('throttle:3,1');
    Route::get('/email/verify/{id}/{hash}', [RecoveryController::class, 'verify'])->middleware('signed:relative')->name('verification.verify');
    Route::post('/ai/quizzes', [AiLearningController::class, 'quiz'])->middleware('throttle:5,1');
    Route::post('/ai/flashcards', [AiLearningController::class, 'flashcards'])->middleware('throttle:5,1');
    Route::post('/ai/assistant', [AiLearningController::class, 'assistant'])->middleware('throttle:10,1');
    Route::post('/ai/explain', [AiLearningController::class, 'assistant'])->middleware('throttle:10,1');
    Route::post('/study-materials/{material}/ocr', [AiLearningController::class, 'ocr'])->middleware('throttle:3,1');
    Route::get('/generated-quiz-sessions', [GeneratedQuizSessionController::class, 'index']);
    Route::get('/generated-quiz-sessions/{session}', [GeneratedQuizSessionController::class, 'show']);
    Route::patch('/generated-quiz-sessions/{session}', [GeneratedQuizSessionController::class, 'update'])->middleware('throttle:120,1');
    Route::post('/generated-quiz-sessions/{session}/complete', [GeneratedQuizSessionController::class, 'complete'])->middleware('throttle:30,1');
    Route::get('/rewards', [RewardController::class, 'index']);
    Route::post('/rewards/claim', [RewardController::class, 'claim'])->middleware('throttle:30,1');
    Route::post('/pet/cosmetics', [RewardController::class, 'cosmetic'])->middleware('throttle:30,1');
    Route::get('/pet/accessories', [PetAccessoryController::class, 'index']);
    Route::post('/pet/accessories/purchase', [PetAccessoryController::class, 'purchase'])->middleware('throttle:30,1');
    Route::post('/pet/accessories/equip', [PetAccessoryController::class, 'equip'])->middleware('throttle:60,1');
    Route::post('/pet/accessories/unequip', [PetAccessoryController::class, 'unequip'])->middleware('throttle:60,1');
    Route::put('/pet/accessories/equipped', [PetAccessoryController::class, 'syncEquipped'])->middleware('throttle:60,1');
    Route::get('/progress/activity-calendar', [ActivityCalendarController::class, 'index']);
    Route::patch('/progress/timezone', [ActivityCalendarController::class, 'timezone'])->middleware('throttle:30,1');
    Route::get('/flashcards', [FlashcardController::class, 'index']);
    Route::post('/flashcards', [FlashcardController::class, 'store'])->middleware('throttle:60,1');
    Route::patch('/flashcards/{card}', [FlashcardController::class, 'update']);
    Route::delete('/flashcards/{card}', [FlashcardController::class, 'destroy']);
    Route::post('/learning-sessions', [LearningCompletionController::class, 'start'])->middleware('throttle:120,1');
    Route::get('/learning-sessions', [LearningCompletionController::class, 'index']);
    Route::get('/learning-sessions/continue', [LearningContinuationController::class, 'index']);
    Route::post('/learning-sessions/flashcards', [LearningContinuationController::class, 'startCards'])->middleware('throttle:60,1');
    Route::get('/learning-sessions/{session}', [LearningContinuationController::class, 'show']);
    Route::patch('/learning-sessions/{session}', [LearningContinuationController::class, 'update'])->middleware('throttle:120,1');
    Route::post('/learning-sessions/{session}/reveal', [LearningCompletionController::class, 'reveal'])->middleware('throttle:120,1');
    Route::post('/learning-sessions/{session}/complete', [LearningCompletionController::class, 'complete'])->middleware('throttle:120,1');
    Route::post('/practice-quiz/start', [LearningCompletionController::class, 'quizStart'])->middleware('throttle:60,1');
    Route::post('/practice-quiz/check', [LearningCompletionController::class, 'quizCheck'])->middleware('throttle:60,1');
    Route::post('/practice-quiz/{session}/complete', [LearningCompletionController::class, 'quizComplete'])->middleware('throttle:60,1');
    Route::get('/subjects', [SubjectController::class, 'index']);
    Route::post('/subjects', [SubjectController::class, 'store']);
    Route::patch('/subjects/{subject}', [SubjectController::class, 'update']);
    Route::delete('/subjects/{subject}', [SubjectController::class, 'destroy']);
    Route::get('/study-materials', [StudyMaterialController::class, 'index']);
    Route::post('/study-materials', [StudyMaterialController::class, 'store'])->middleware('throttle:30,1');
    Route::get('/study-materials/{material}', [StudyMaterialController::class, 'show']);
    Route::patch('/study-materials/{material}', [StudyMaterialController::class, 'update']);
    Route::delete('/study-materials/{material}', [StudyMaterialController::class, 'destroy']);
    Route::get('/study-materials/{material}/file', [StudyMaterialController::class, 'file']);
    Route::get('/pet', [PetController::class, 'show']);
    Route::post('/pet', [PetController::class, 'store']);
    Route::patch('/pet', [PetController::class, 'update']);
    Route::get('/leaderboard', [GlobalLeaderboardController::class, 'index']);
    Route::get('/leaderboard/me', [GlobalLeaderboardController::class, 'me']);
    Route::get('/notifications', [NotificationController::class, 'index']);
    Route::get('/notifications/unread-count', [NotificationController::class, 'unreadCount']);
    Route::post('/notifications/read-all', [NotificationController::class, 'markAllAsRead']);
    Route::delete('/notifications/read', [NotificationController::class, 'clearRead']);
    Route::post('/notifications/{id}/read', [NotificationController::class, 'markAsRead']);
    Route::get('/notifications/{id}/open', [NotificationController::class, 'open']);
    Route::delete('/notifications/{id}', [NotificationController::class, 'destroy']);
    Route::middleware('role:teacher')->prefix('teacher')->group(function () {
        Route::get('/dashboard', [TeacherDashboardController::class, 'show']);
        Route::get('/profile', [TeacherProfileController::class, 'show']);
        Route::put('/profile', [TeacherProfileController::class, 'update']);
        Route::get('/profile/avatar', [TeacherProfileController::class, 'avatar']);
        Route::post('/profile/avatar', [TeacherProfileController::class, 'uploadAvatar'])->middleware('throttle:15,1');
        Route::delete('/profile/avatar', [TeacherProfileController::class, 'deleteAvatar'])->middleware('throttle:15,1');
        Route::put('/profile/email', [TeacherProfileController::class, 'updateEmail'])->middleware('throttle:10,1');
        Route::put('/profile/password', [TeacherProfileController::class, 'updatePassword'])->middleware('throttle:10,1');
        Route::get('/classrooms', [TeacherClassroomController::class, 'index']);
        Route::post('/classrooms', [TeacherClassroomController::class, 'store'])->middleware('throttle:30,1');
        Route::get('/classrooms/{id}', [TeacherClassroomController::class, 'show'])->whereNumber('id');
        Route::put('/classrooms/{id}', [TeacherClassroomController::class, 'update'])->whereNumber('id');
        Route::delete('/classrooms/{id}', [TeacherClassroomController::class, 'destroy'])->whereNumber('id');
        Route::post('/classrooms/{id}/archive', [TeacherClassroomController::class, 'archive'])->whereNumber('id');
        Route::post('/classrooms/{id}/restore', [TeacherClassroomController::class, 'restore'])->whereNumber('id');
        Route::post('/classrooms/{id}/regenerate-code', [TeacherClassroomController::class, 'regenerateCode'])->whereNumber('id')->middleware('throttle:20,1');
        Route::post('/classrooms/{id}/disable-code', [TeacherClassroomController::class, 'disableCode'])->whereNumber('id');
        Route::get('/classrooms/{id}/students', [TeacherClassroomController::class, 'students'])->whereNumber('id');
        Route::delete('/classrooms/{id}/students/{studentId}', [TeacherClassroomController::class, 'removeStudent'])->whereNumber(['id', 'studentId']);
        Route::post('/classrooms/{id}/materials', [ClassroomMaterialController::class, 'store'])->whereNumber('id')->middleware('throttle:30,1');
        Route::get('/performance/overview', [TeacherPerformanceController::class, 'overview']);
        Route::get('/classrooms/{id}/performance', [TeacherPerformanceController::class, 'classroom'])->whereNumber('id');
        Route::get('/materials/{id}/performance', [TeacherPerformanceController::class, 'material'])->whereNumber('id');
        Route::get('/students/{id}/performance', [TeacherPerformanceController::class, 'student'])->whereNumber('id');
        Route::post('/quizzes/generate', [TeacherQuizController::class, 'generate'])->middleware('throttle:10,1');
        Route::get('/quizzes', [TeacherQuizController::class, 'index']);
        Route::post('/quizzes', [TeacherQuizController::class, 'store'])->middleware('throttle:20,1');
        Route::get('/quizzes/{id}', [TeacherQuizController::class, 'show'])->whereNumber('id');
        Route::put('/quizzes/{id}', [TeacherQuizController::class, 'update'])->whereNumber('id');
        Route::post('/quizzes/{id}/publish', [TeacherQuizController::class, 'publish'])->whereNumber('id');
        Route::post('/quizzes/{id}/close', [TeacherQuizController::class, 'close'])->whereNumber('id');
        Route::delete('/quizzes/{id}', [TeacherQuizController::class, 'destroy'])->whereNumber('id');
    });
    Route::get('/classrooms/{id}/materials', [ClassroomMaterialController::class, 'index'])->whereNumber('id');
    Route::get('/materials/{id}', [ClassroomMaterialController::class, 'show'])->whereNumber('id');
    Route::get('/materials/{id}/download', [ClassroomMaterialController::class, 'download'])->whereNumber('id');
    Route::middleware('role:teacher')->group(function () {
        Route::put('/materials/{id}', [ClassroomMaterialController::class, 'update'])->whereNumber('id');
        Route::delete('/materials/{id}', [ClassroomMaterialController::class, 'destroy'])->whereNumber('id');
    });
    Route::middleware('role:student')->prefix('student')->group(function () {
        Route::get('/classrooms', [StudentClassroomController::class, 'index']);
        Route::post('/classrooms/join', [StudentClassroomController::class, 'join'])->middleware('throttle:20,1');
        Route::get('/classrooms/{id}', [StudentClassroomController::class, 'show'])->whereNumber('id');
        Route::get('/classrooms/{id}/materials', [StudentClassroomController::class, 'materials'])->whereNumber('id');
        Route::get('/classrooms/{id}/quizzes', [StudentClassroomController::class, 'quizzes'])->whereNumber('id');
        Route::get('/classrooms/{id}/classmates', [StudentClassroomController::class, 'classmates'])->whereNumber('id');
        Route::get('/classrooms/{id}/leaderboard', [StudentClassroomController::class, 'leaderboard'])->whereNumber('id');
        Route::delete('/classrooms/{id}/leave', [StudentClassroomController::class, 'leave'])->whereNumber('id');
        Route::get('/assigned-quizzes', [StudentAssignedQuizController::class, 'index']);
        Route::get('/assigned-quizzes/sessions/{sessionId}', [StudentAssignedQuizController::class, 'session']);
        Route::get('/assigned-quizzes/{id}', [StudentAssignedQuizController::class, 'show'])->whereNumber('id');
        Route::post('/assigned-quizzes/{id}/start', [StudentAssignedQuizController::class, 'start'])->whereNumber('id')->middleware('throttle:30,1');
        Route::post('/assigned-quizzes/{id}/submit', [StudentAssignedQuizController::class, 'submit'])->whereNumber('id')->middleware('throttle:30,1');
    });
    Route::get('/user', fn (Request $request) => response()->json([
        'id' => $request->user()->id,
        'name' => $request->user()->name,
        'display_name' => $request->user()->display_name,
        'email' => $request->user()->email,
        'role' => $request->user()->role ?? 'student',
        'avatar_url' => $request->user()->avatar_path
            ? '/api/teacher/profile/avatar?v='.($request->user()->updated_at?->timestamp ?? time())
            : null,
        'email_verified_at' => $request->user()->email_verified_at,
    ]));
    // Preserve the existing profile-name editor, with server validation.
    Route::patch('/user', function (Request $request) {
        $data = $request->validate(['name' => ['required', 'string', 'max:80']]);
        $request->user()->update(['name' => trim($data['name'])]);

        return response()->json([
            'id' => $request->user()->id,
            'name' => $request->user()->name,
            'email' => $request->user()->email,
            'role' => $request->user()->role ?? 'student',
            'email_verified_at' => $request->user()->email_verified_at,
        ]);
    });
});
