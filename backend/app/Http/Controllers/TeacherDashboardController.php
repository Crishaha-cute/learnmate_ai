<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class TeacherDashboardController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        $teacher = $request->user();

        return response()->json([
            'teacher' => [
                'id' => $teacher->id,
                'name' => $teacher->name,
                'email' => $teacher->email,
                'role' => $teacher->role ?? 'teacher',
                'email_verified_at' => $teacher->email_verified_at,
            ],
            'stats' => [
                'classrooms_count' => 0,
                'students_count' => 0,
                'materials_count' => 0,
                'assessments_count' => 0,
            ],
        ]);
    }
}
