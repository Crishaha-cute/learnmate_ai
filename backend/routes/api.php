<?php

use App\Http\Controllers\ActivityCalendarController;
use App\Http\Controllers\AiLearningController;
use App\Http\Controllers\GeneratedQuizSessionController;
use App\Http\Controllers\RewardController;
use App\Http\Controllers\Auth\RecoveryController;
use App\Http\Controllers\FlashcardController;
use App\Http\Controllers\LearningCompletionController;
use App\Http\Controllers\LearningContinuationController;
use App\Http\Controllers\PetController;
use App\Http\Controllers\StudyMaterialController;
use App\Http\Controllers\SubjectController;
use App\Http\Controllers\TeacherDashboardController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::middleware('auth:sanctum')->group(function () {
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
    Route::middleware('role:teacher')->prefix('teacher')->group(function () {
        Route::get('/dashboard', [TeacherDashboardController::class, 'show']);
    });
    Route::get('/user', fn (Request $request) => response()->json([
        'id' => $request->user()->id,
        'name' => $request->user()->name,
        'email' => $request->user()->email,
        'role' => $request->user()->role ?? 'student',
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
