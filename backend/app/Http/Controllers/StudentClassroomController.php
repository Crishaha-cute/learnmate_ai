<?php

namespace App\Http\Controllers;

use App\Models\Assignment;
use App\Models\Classroom;
use App\Models\ClassroomEnrollment;
use App\Models\ClassroomMaterial;
use App\Models\LearningSession;
use App\Services\NotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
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

    public function join(Request $request, NotificationService $notifications): JsonResponse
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

        $notifications->notifyStudentJoinedClassroom($classroom, $request->user());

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

    public function show(Request $request, int $id): JsonResponse
    {
        [$classroom, $enrollment] = $this->findEnrolledClassroom($request, $id);

        $classroom->load('teacher:id,name,display_name');
        $materialsCount = ClassroomMaterial::where('classroom_id', $classroom->id)->count();
        $quizzesCount = Assignment::where('classroom_id', $classroom->id)
            ->whereNotNull('generated_quiz_id')
            ->whereNotNull('published_at')
            ->whereIn('status', ['active', 'closed'])
            ->count();
        $classmatesCount = ClassroomEnrollment::where('classroom_id', $classroom->id)
            ->where('status', 'active')
            ->count();

        $recentMaterials = ClassroomMaterial::query()
            ->where('classroom_id', $classroom->id)
            ->latest('created_at')
            ->limit(4)
            ->get(['id', 'title', 'file_type', 'file_size', 'created_at'])
            ->map(fn (ClassroomMaterial $m) => [
                'id' => $m->id,
                'title' => $m->title,
                'file_type' => $m->file_type,
                'file_size' => $m->file_size,
                'created_at' => $m->created_at?->toISOString(),
            ]);

        $upcomingQuizzes = Assignment::query()
            ->where('classroom_id', $classroom->id)
            ->whereNotNull('generated_quiz_id')
            ->whereNotNull('published_at')
            ->where('status', 'active')
            ->orderBy('due_at')
            ->limit(4)
            ->get(['id', 'title', 'question_count', 'difficulty', 'due_at', 'starts_at'])
            ->map(fn (Assignment $a) => [
                'id' => $a->id,
                'title' => $a->title,
                'question_count' => (int) $a->question_count,
                'difficulty' => $a->difficulty,
                'starts_at' => $a->starts_at?->toISOString(),
                'due_at' => $a->due_at?->toISOString(),
            ]);

        return response()->json([
            'classroom' => [
                'id' => $classroom->id,
                'name' => $classroom->name,
                'subject' => $classroom->subject,
                'section' => $classroom->section,
                'description' => $classroom->description,
                'teacher_name' => $classroom->teacher?->display_name ?: $classroom->teacher?->name ?? 'Teacher',
                'enrolled_at' => ($enrollment->enrolled_at ?? $enrollment->created_at)?->toISOString(),
                'materials_count' => $materialsCount,
                'quizzes_count' => $quizzesCount,
                'classmates_count' => $classmatesCount,
            ],
            'recent_materials' => $recentMaterials->values(),
            'upcoming_quizzes' => $upcomingQuizzes->values(),
        ]);
    }

    public function materials(Request $request, int $id): JsonResponse
    {
        [$classroom] = $this->findEnrolledClassroom($request, $id);

        $materials = ClassroomMaterial::query()
            ->where('classroom_id', $classroom->id)
            ->select([
                'id', 'classroom_id', 'uploaded_by', 'title', 'description',
                'original_filename', 'file_type', 'mime_type', 'file_size',
                'extraction_status', 'extraction_error', 'created_at', 'updated_at',
            ])
            ->with('uploader:id,name,display_name')
            ->latest('created_at')
            ->get()
            ->map(fn (ClassroomMaterial $m) => [
                'id' => $m->id,
                'classroom_id' => $m->classroom_id,
                'uploaded_by' => $m->uploaded_by,
                'uploader_name' => $m->uploader?->display_name ?: $m->uploader?->name ?? 'Teacher',
                'title' => $m->title,
                'description' => $m->description,
                'original_filename' => $m->original_filename,
                'file_type' => $m->file_type,
                'mime_type' => $m->mime_type,
                'file_size' => $m->file_size,
                'extraction_status' => $m->extraction_status,
                'extraction_error' => $m->extraction_error,
                'created_at' => $m->created_at?->toISOString(),
                'updated_at' => $m->updated_at?->toISOString(),
            ]);

        return response()->json([
            'materials' => $materials->values(),
        ]);
    }

    public function quizzes(Request $request, int $id): JsonResponse
    {
        [$classroom] = $this->findEnrolledClassroom($request, $id);
        $studentId = $request->user()->id;
        $now = Carbon::now();

        $assignments = Assignment::query()
            ->where('classroom_id', $classroom->id)
            ->whereNotNull('generated_quiz_id')
            ->whereNotNull('published_at')
            ->whereIn('status', ['active', 'closed'])
            ->with(['classroomMaterial:id,title', 'teacher:id,name,display_name'])
            ->latest('published_at')
            ->get();

        $sessions = LearningSession::query()
            ->where('user_id', $studentId)
            ->whereIn('assignment_id', $assignments->pluck('id'))
            ->latest('created_at')
            ->get()
            ->groupBy('assignment_id');

        $quizzes = $assignments->map(function (Assignment $a) use ($sessions, $now) {
            $itemSessions = $sessions->get($a->id, collect());
            $completed = $itemSessions->filter(fn (LearningSession $s) => $s->completed_at !== null);
            $inProgress = $itemSessions->first(fn (LearningSession $s) => $s->completed_at === null);
            $completedCount = $completed->count();

            if ($a->starts_at && $a->starts_at->gt($now)) {
                $status = 'upcoming';
            } elseif ($inProgress) {
                $status = 'in_progress';
            } elseif ($completedCount > 0) {
                $status = 'completed';
            } elseif ($a->status === 'closed' || $a->closed_at !== null || ($a->due_at && $a->due_at->lt($now))) {
                $status = 'overdue';
            } else {
                $status = 'available';
            }

            return [
                'id' => $a->id,
                'title' => $a->title,
                'question_count' => (int) $a->question_count,
                'difficulty' => $a->difficulty,
                'allowed_attempts' => (int) $a->allowed_attempts,
                'attempts_used' => $completedCount,
                'starts_at' => $a->starts_at?->toISOString(),
                'due_at' => $a->due_at?->toISOString(),
                'student_status' => $status,
                'in_progress_session_id' => $inProgress?->id,
                'latest_session_id' => $completed->first()?->id,
            ];
        });

        return response()->json([
            'quizzes' => $quizzes->values(),
        ]);
    }

    public function classmates(Request $request, int $id): JsonResponse
    {
        [$classroom] = $this->findEnrolledClassroom($request, $id);

        $classmates = ClassroomEnrollment::query()
            ->where('classroom_id', $classroom->id)
            ->where('status', 'active')
            ->with('student:id,name')
            ->orderBy('enrolled_at')
            ->get()
            ->map(fn (ClassroomEnrollment $e) => [
                'id' => $e->student_id,
                'name' => $e->student?->name ?? 'Student',
                'is_self' => $e->student_id === $request->user()->id,
            ]);

        return response()->json([
            'classmates' => $classmates->values(),
        ]);
    }

    public function leaderboard(Request $request, int $id): JsonResponse
    {
        [$classroom] = $this->findEnrolledClassroom($request, $id);
        $currentStudentId = $request->user()->id;

        $enrollments = ClassroomEnrollment::query()
            ->where('classroom_id', $classroom->id)
            ->where('status', 'active')
            ->with('student:id,name')
            ->orderBy('enrolled_at')
            ->get();

        $studentIds = $enrollments->pluck('student_id')->filter()->values();

        $assignmentIds = Assignment::query()
            ->where('classroom_id', $classroom->id)
            ->whereNotNull('generated_quiz_id')
            ->whereNotNull('published_at')
            ->whereIn('status', ['active', 'closed'])
            ->pluck('id');

        $attempts = ($studentIds->isEmpty() || $assignmentIds->isEmpty())
            ? collect()
            : LearningSession::query()
                ->where('activity_type', 'generated_quiz')
                ->whereIn('user_id', $studentIds)
                ->whereIn('assignment_id', $assignmentIds)
                ->whereNotNull('completed_at')
                ->get(['id', 'user_id', 'assignment_id', 'source_id', 'result', 'completed_at']);

        $rows = $enrollments->map(function (ClassroomEnrollment $enrollment) use ($attempts, $currentStudentId) {
            $studentId = $enrollment->student_id;
            $stAttempts = $attempts->where('user_id', $studentId);

            $bestPerQuiz = $stAttempts
                ->filter(fn (LearningSession $s) => is_array($s->result))
                ->groupBy(fn (LearningSession $s) => (string) ($s->assignment_id ?? $s->source_id))
                ->map(fn (Collection $group) => $group->sortByDesc(fn (LearningSession $s) => (int) ($s->result['score'] ?? 0))->first())
                ->filter();

            $completedCount = $bestPerQuiz->count();

            $scores = $bestPerQuiz->map(function (LearningSession $session) {
                $total = (int) ($session->result['total'] ?? 0);
                if ($total <= 0) {
                    return null;
                }
                $score = (int) ($session->result['score'] ?? 0);

                return round(($score / $total) * 100, 1);
            })->filter(fn ($v) => $v !== null);

            $correct = 0;
            $incorrect = 0;
            foreach ($bestPerQuiz as $attempt) {
                foreach ($attempt->result['questions'] ?? [] as $rq) {
                    $answerText = trim((string) ($rq['answer'] ?? ''));
                    if ($answerText === '') {
                        continue;
                    }
                    if (! empty($rq['correct'])) {
                        $correct++;
                    } else {
                        $incorrect++;
                    }
                }
            }
            $answered = $correct + $incorrect;
            $accuracyRate = $answered > 0 ? round(($correct / $answered) * 100, 1) : null;

            return [
                'id' => $studentId,
                'name' => $enrollment->student?->name ?? 'Student',
                'is_self' => $studentId === $currentStudentId,
                'completed_count' => $completedCount,
                'total_correct_answers' => $correct,
                'total_answered_questions' => $answered,
                'accuracy_rate' => $accuracyRate,
                'average_score' => $scores->isNotEmpty() ? round($scores->avg(), 1) : null,
            ];
        });

        $rank = 1;
        $leaderboard = $rows
            ->sort(function (array $a, array $b) {
                $aHas = $a['completed_count'] > 0 ? 1 : 0;
                $bHas = $b['completed_count'] > 0 ? 1 : 0;
                if ($aHas !== $bHas) {
                    return $bHas <=> $aHas;
                }

                return [$b['total_correct_answers'], $b['accuracy_rate'] ?? -1, $b['completed_count']]
                    <=> [$a['total_correct_answers'], $a['accuracy_rate'] ?? -1, $a['completed_count']];
            })
            ->map(function (array $row) use (&$rank) {
                $row['rank'] = $row['completed_count'] > 0 ? $rank++ : null;

                return $row;
            })
            ->values();

        return response()->json([
            'leaderboard' => $leaderboard,
        ]);
    }

    public function leave(Request $request, int $id): JsonResponse
    {
        [$classroom, $enrollment] = $this->findEnrolledClassroom($request, $id);

        DB::transaction(function () use ($enrollment) {
            $enrollment->update(['status' => 'removed']);
        });

        return response()->json([
            'message' => sprintf('You have left "%s".', $classroom->name),
        ]);
    }

    /**
     * @return array{0: Classroom, 1: ClassroomEnrollment}
     */
    private function findEnrolledClassroom(Request $request, int $id): array
    {
        $classroom = Classroom::query()
            ->whereNull('archived_at')
            ->findOrFail($id);

        $enrollment = ClassroomEnrollment::query()
            ->where('classroom_id', $classroom->id)
            ->where('student_id', $request->user()->id)
            ->where('status', 'active')
            ->first();

        if (! $enrollment) {
            abort(403, 'You are not enrolled in this classroom.');
        }

        return [$classroom, $enrollment];
    }
}
