<?php

namespace App\Http\Controllers;

use App\Models\Classroom;
use App\Models\ClassroomEnrollment;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

class TeacherClassroomController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $teacherId = $request->user()->id;
        $status = $request->query('status', 'active');
        $search = trim((string) $request->query('search', ''));

        $query = Classroom::query()
            ->where('teacher_id', $teacherId)
            ->withCount([
                'enrollments as students_count' => fn ($q) => $q->where('status', 'active'),
                'assignments as assignments_count' => fn ($q) => $q->where('status', 'active'),
            ]);

        if ($status === 'active') {
            $query->whereNull('archived_at');
        } elseif ($status === 'archived') {
            $query->whereNotNull('archived_at');
        }

        if ($search !== '') {
            $like = '%'.addcslashes($search, '%_\\').'%';
            $query->where(function ($q) use ($like) {
                $q->where('name', 'like', $like)
                    ->orWhere('subject', 'like', $like)
                    ->orWhere('section', 'like', $like)
                    ->orWhere('join_code', 'like', $like);
            });
        }

        $classrooms = $query
            ->latest('created_at')
            ->get()
            ->map(fn (Classroom $c) => $this->serializeClassroom($c));

        return response()->json([
            'classrooms' => $classrooms->values(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'subject' => ['required', 'string', 'max:100'],
            'section' => ['nullable', 'string', 'max:60'],
            'description' => ['nullable', 'string', 'max:1000'],
        ]);

        $classroom = DB::transaction(function () use ($request, $data) {
            return Classroom::create([
                'teacher_id' => $request->user()->id,
                'name' => trim($data['name']),
                'subject' => trim($data['subject']),
                'section' => isset($data['section']) && trim($data['section']) !== '' ? trim($data['section']) : null,
                'description' => isset($data['description']) && trim($data['description']) !== '' ? trim($data['description']) : null,
                'join_code' => Classroom::generateUniqueJoinCode(),
                'join_code_enabled' => true,
            ]);
        });

        $classroom->students_count = 0;
        $classroom->assignments_count = 0;

        return response()->json([
            'message' => 'Classroom created successfully.',
            'classroom' => $this->serializeClassroom($classroom),
        ], 201);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $classroom = $this->findOwnedClassroom($request, $id);
        $classroom->loadCount([
            'enrollments as students_count' => fn ($q) => $q->where('status', 'active'),
            'assignments as assignments_count' => fn ($q) => $q->where('status', 'active'),
        ]);

        $students = $this->getEnrolledStudents($classroom);
        $assignments = $classroom->assignments()
            ->latest('created_at')
            ->limit(10)
            ->get(['id', 'title', 'type', 'status', 'due_at', 'created_at'])
            ->map(fn ($a) => [
                'id' => $a->id,
                'title' => $a->title,
                'type' => $a->type,
                'status' => $a->status,
                'due_at' => $a->due_at?->toISOString(),
            ]);

        return response()->json([
            'classroom' => $this->serializeClassroom($classroom),
            'students' => $students,
            'assignments' => $assignments->values(),
        ]);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $classroom = $this->findOwnedClassroom($request, $id);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'subject' => ['required', 'string', 'max:100'],
            'section' => ['nullable', 'string', 'max:60'],
            'description' => ['nullable', 'string', 'max:1000'],
        ]);

        $classroom->update([
            'name' => trim($data['name']),
            'subject' => trim($data['subject']),
            'section' => isset($data['section']) && trim($data['section']) !== '' ? trim($data['section']) : null,
            'description' => isset($data['description']) && trim($data['description']) !== '' ? trim($data['description']) : null,
        ]);

        $classroom->loadCount([
            'enrollments as students_count' => fn ($q) => $q->where('status', 'active'),
            'assignments as assignments_count' => fn ($q) => $q->where('status', 'active'),
        ]);

        return response()->json([
            'message' => 'Classroom updated successfully.',
            'classroom' => $this->serializeClassroom($classroom),
        ]);
    }

    public function destroy(Request $request, int $id): Response
    {
        $classroom = $this->findOwnedClassroom($request, $id);

        DB::transaction(function () use ($classroom) {
            $classroom->delete();
        });

        return response()->noContent();
    }

    public function archive(Request $request, int $id): JsonResponse
    {
        $classroom = $this->findOwnedClassroom($request, $id);
        if (! $classroom->archived_at) {
            $classroom->forceFill(['archived_at' => now()])->save();
        }
        $classroom->loadCount([
            'enrollments as students_count' => fn ($q) => $q->where('status', 'active'),
            'assignments as assignments_count' => fn ($q) => $q->where('status', 'active'),
        ]);

        return response()->json([
            'message' => 'Classroom archived.',
            'classroom' => $this->serializeClassroom($classroom),
        ]);
    }

    public function restore(Request $request, int $id): JsonResponse
    {
        $classroom = $this->findOwnedClassroom($request, $id);
        if ($classroom->archived_at) {
            $classroom->forceFill(['archived_at' => null])->save();
        }
        $classroom->loadCount([
            'enrollments as students_count' => fn ($q) => $q->where('status', 'active'),
            'assignments as assignments_count' => fn ($q) => $q->where('status', 'active'),
        ]);

        return response()->json([
            'message' => 'Classroom restored.',
            'classroom' => $this->serializeClassroom($classroom),
        ]);
    }

    public function regenerateCode(Request $request, int $id): JsonResponse
    {
        $classroom = $this->findOwnedClassroom($request, $id);

        DB::transaction(function () use ($classroom) {
            $classroom->forceFill([
                'join_code' => Classroom::generateUniqueJoinCode(),
                'join_code_enabled' => true,
            ])->save();
        });

        $classroom->loadCount([
            'enrollments as students_count' => fn ($q) => $q->where('status', 'active'),
            'assignments as assignments_count' => fn ($q) => $q->where('status', 'active'),
        ]);

        return response()->json([
            'message' => 'Join code regenerated.',
            'classroom' => $this->serializeClassroom($classroom),
        ]);
    }

    public function disableCode(Request $request, int $id): JsonResponse
    {
        $classroom = $this->findOwnedClassroom($request, $id);
        $classroom->forceFill(['join_code_enabled' => false])->save();

        $classroom->loadCount([
            'enrollments as students_count' => fn ($q) => $q->where('status', 'active'),
            'assignments as assignments_count' => fn ($q) => $q->where('status', 'active'),
        ]);

        return response()->json([
            'message' => 'Join code disabled.',
            'classroom' => $this->serializeClassroom($classroom),
        ]);
    }

    public function students(Request $request, int $id): JsonResponse
    {
        $classroom = $this->findOwnedClassroom($request, $id);

        return response()->json([
            'students' => $this->getEnrolledStudents($classroom),
        ]);
    }

    public function removeStudent(Request $request, int $id, int $studentId): JsonResponse
    {
        $classroom = $this->findOwnedClassroom($request, $id);

        $enrollment = ClassroomEnrollment::query()
            ->where('classroom_id', $classroom->id)
            ->where('student_id', $studentId)
            ->where('status', 'active')
            ->firstOrFail();

        $enrollment->update(['status' => 'removed']);

        return response()->json([
            'message' => 'Student removed from classroom.',
        ]);
    }

    private function findOwnedClassroom(Request $request, int $id): Classroom
    {
        return Classroom::query()
            ->where('teacher_id', $request->user()->id)
            ->findOrFail($id);
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function getEnrolledStudents(Classroom $classroom): array
    {
        return $classroom->enrollments()
            ->where('status', 'active')
            ->with('student:id,name,email')
            ->latest('enrolled_at')
            ->get()
            ->map(fn (ClassroomEnrollment $e) => [
                'id' => $e->student_id,
                'name' => $e->student?->name ?? 'Student',
                'email' => $e->student?->email ?? '',
                'enrolled_at' => ($e->enrolled_at ?? $e->created_at)?->toISOString(),
            ])
            ->values()
            ->all();
    }

    private function serializeClassroom(Classroom $classroom): array
    {
        return [
            'id' => $classroom->id,
            'teacher_id' => $classroom->teacher_id,
            'name' => $classroom->name,
            'subject' => $classroom->subject ?? '',
            'section' => $classroom->section,
            'description' => $classroom->description,
            'join_code' => $classroom->join_code,
            'join_code_enabled' => (bool) $classroom->join_code_enabled,
            'status' => $classroom->archived_at ? 'archived' : 'active',
            'archived_at' => $classroom->archived_at?->toISOString(),
            'created_at' => $classroom->created_at?->toISOString(),
            'students_count' => (int) ($classroom->students_count ?? 0),
            'assignments_count' => (int) ($classroom->assignments_count ?? 0),
        ];
    }
}
