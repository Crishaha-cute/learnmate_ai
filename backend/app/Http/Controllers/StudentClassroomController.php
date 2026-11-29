<?php

namespace App\Http\Controllers;

use App\Models\Classroom;
use App\Models\ClassroomEnrollment;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class StudentClassroomController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $studentId = $request->user()->id;

        $classrooms = ClassroomEnrollment::query()
            ->where('student_id', $studentId)
            ->where('status', 'active')
            ->whereHas('classroom', fn ($q) => $q->whereNull('archived_at'))
            ->with(['classroom:id,teacher_id,name,subject,section,created_at', 'classroom.teacher:id,name,display_name'])
            ->latest('enrolled_at')
            ->get()
            ->map(function (ClassroomEnrollment $enrollment) {
                $c = $enrollment->classroom;
                return [
                    'id' => $c->id,
                    'name' => $c->name,
                    'subject' => $c->subject,
                    'section' => $c->section,
                    'teacher_name' => $c->teacher?->display_name ?: $c->teacher?->name ?? 'Teacher',
                    'enrolled_at' => ($enrollment->enrolled_at ?? $enrollment->created_at)?->toISOString(),
                ];
            });

        return response()->json([
            'classrooms' => $classrooms->values(),
        ]);
    }

    public function join(Request $request): JsonResponse
    {
        $data = $request->validate([
            'join_code' => ['required', 'string', 'max:16'],
        ]);

        $code = strtoupper(trim($data['join_code']));
        if ($code === '') {
            throw ValidationException::withMessages([
                'join_code' => ['Enter a classroom join code.'],
            ]);
        }

        $classroom = Classroom::query()
            ->where('join_code', $code)
            ->whereNull('archived_at')
            ->where('join_code_enabled', true)
            ->with('teacher:id,name,display_name')
            ->first();

        if (! $classroom) {
            throw ValidationException::withMessages([
                'join_code' => ['Invalid or disabled classroom join code.'],
            ]);
        }

        $studentId = $request->user()->id;

        $enrollment = DB::transaction(function () use ($classroom, $studentId) {
            $existing = ClassroomEnrollment::query()
                ->where('classroom_id', $classroom->id)
                ->where('student_id', $studentId)
                ->lockForUpdate()
                ->first();

            if ($existing) {
                if ($existing->status === 'active') {
                    throw ValidationException::withMessages([
                        'join_code' => ['You are already enrolled in this classroom.'],
                    ]);
                }

                $existing->update([
                    'status' => 'active',
                    'enrolled_at' => now(),
                ]);

                return $existing;
            }

            return ClassroomEnrollment::create([
                'classroom_id' => $classroom->id,
                'student_id' => $studentId,
                'status' => 'active',
                'enrolled_at' => now(),
            ]);
        });

        return response()->json([
            'message' => 'Successfully enrolled in classroom.',
            'classroom' => [
                'id' => $classroom->id,
                'name' => $classroom->name,
                'subject' => $classroom->subject,
                'section' => $classroom->section,
                'teacher_name' => $classroom->teacher?->display_name ?: $classroom->teacher?->name ?? 'Teacher',
                'enrolled_at' => $enrollment->enrolled_at?->toISOString(),
            ],
        ], 201);
    }
}
