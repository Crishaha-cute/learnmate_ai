<?php

use App\Http\Controllers\PetController;
use App\Http\Controllers\StudyMaterialController;
use App\Http\Controllers\SubjectController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::middleware('auth:sanctum')->group(function () {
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
    Route::get('/user', fn (Request $request) => response()->json($request->user()->only(['id', 'name', 'email'])));
    // Preserve the existing profile-name editor, with server validation.
    Route::patch('/user', function (Request $request) {
        $data = $request->validate(['name' => ['required', 'string', 'max:80']]);
        $request->user()->update(['name' => trim($data['name'])]);

        return response()->json($request->user()->only(['id', 'name', 'email']));
    });
});
