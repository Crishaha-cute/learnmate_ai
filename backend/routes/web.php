<?php

use App\Http\Controllers\Auth\SessionController;
use Illuminate\Support\Facades\Route;

Route::get('/', fn () => response()->json(['service' => 'LearnMate AI API']));
Route::post('/register', [SessionController::class, 'register'])->middleware('throttle:registration');
Route::post('/login', [SessionController::class, 'login'])->middleware('throttle:login');
Route::post('/logout', [SessionController::class, 'logout'])->middleware('auth:sanctum');
