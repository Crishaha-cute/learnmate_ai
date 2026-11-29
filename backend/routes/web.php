<?php

use App\Http\Controllers\Auth\GoogleAuthController;
use App\Http\Controllers\Auth\SessionController;
use App\Http\Controllers\Auth\RecoveryController;
use Illuminate\Support\Facades\Route;

Route::get('/', fn () => response()->json(['service' => 'LearnMate AI API']));
Route::post('/register', [SessionController::class, 'register'])->middleware('throttle:registration');
Route::post('/login', [SessionController::class, 'login'])->middleware('throttle:login');
Route::post('/logout', [SessionController::class, 'logout'])->middleware('auth:sanctum');
Route::post('/forgot-password', [RecoveryController::class, 'forgot'])->middleware('throttle:5,1');
Route::post('/reset-password', [RecoveryController::class, 'reset'])->middleware('throttle:5,1');
Route::get('/auth/google/redirect', [GoogleAuthController::class, 'redirect'])->middleware('throttle:20,1');
Route::get('/auth/google/callback', [GoogleAuthController::class, 'callback'])->middleware('throttle:20,1');
