<?php

namespace App\Http\Controllers;

use App\Models\Assignment;
use App\Models\Classroom;
use App\Models\ClassroomEnrollment;
use App\Models\ClassroomMaterial;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Notifications\DatabaseNotification;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\Response;

class NotificationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'filter' => ['nullable', Rule::in(['all', 'unread'])],
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'between:1,50'],
        ]);

        $user = $request->user();
        $query = $user->notifications()->latest('created_at');

        if (($data['filter'] ?? 'all') === 'unread') {
            $query->whereNull('read_at');
        }

        $page = $query->paginate($data['per_page'] ?? 15);
        $unreadCount = $user->unreadNotifications()->count();

        return response()->json([
            'notifications' => $page->getCollection()->map(fn (DatabaseNotification $n) => $this->serialize($n))->values(),
            'unread_count' => $unreadCount,
            'meta' => [
                'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(),
                'per_page' => $page->perPage(),
                'total' => $page->total(),
            ],
        ]);
    }

    public function unreadCount(Request $request): JsonResponse
    {
        return response()->json([
            'unread_count' => $request->user()->unreadNotifications()->count(),
        ]);
    }

    public function markAsRead(Request $request, string $id): JsonResponse
    {
        $notification = $this->findOwnedNotification($request->user(), $id);
        $notification->markAsRead();

        return response()->json([
            'notification' => $this->serialize($notification->fresh()),
            'unread_count' => $request->user()->unreadNotifications()->count(),
        ]);
    }

    public function markAllAsRead(Request $request): JsonResponse
    {
        $request->user()->unreadNotifications()->update([
            'read_at' => now(),
            'updated_at' => now(),
        ]);

        return response()->json([
            'message' => 'All notifications marked as read.',
            'unread_count' => 0,
        ]);
    }

    public function destroy(Request $request, string $id): Response
    {
        $notification = $this->findOwnedNotification($request->user(), $id);
        $notification->delete();

        return response()->noContent();
    }

    public function clearRead(Request $request): JsonResponse
    {
        $request->user()->notifications()->whereNotNull('read_at')->delete();

        return response()->json([
            'message' => 'Read notifications cleared.',
            'unread_count' => $request->user()->unreadNotifications()->count(),
        ]);
    }

    public function open(Request $request, string $id): JsonResponse
    {
        $user = $request->user();
        $notification = $this->findOwnedNotification($user, $id);
        $notification->markAsRead();

        $payload = is_array($notification->data) ? $notification->data : [];
        $actionUrl = is_string($payload['action_url'] ?? null) ? $payload['action_url'] : null;

        [$available, $reason] = $this->verifyDestination($user, $notification->type, $payload);

        return response()->json([
            'available' => $available,
            'action_url' => $available ? $actionUrl : null,
            'reason' => $available ? null : $reason,
            'unread_count' => $user->unreadNotifications()->count(),
        ]);
    }

    private function findOwnedNotification(User $user, string $id): DatabaseNotification
    {
        return $user->notifications()->whereKey($id)->firstOrFail();
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{0: bool, 1: string|null}
     */
    private function verifyDestination(User $user, string $type, array $data): array
    {
        $classroomId = isset($data['classroom_id']) ? (int) $data['classroom_id'] : null;

        if (in_array($type, ['classroom_material_added', 'classroom_material_updated', 'classroom_material_removed', 'classroom_quiz_published', 'classroom_joined'], true)) {
            if (! $classroomId) {
                return [false, 'This classroom is no longer available.'];
            }

            $classroom = Classroom::query()->whereNull('archived_at')->find($classroomId);
            if (! $classroom) {
                return [false, 'This classroom is no longer available.'];
            }

            $enrolled = ClassroomEnrollment::query()
                ->where('classroom_id', $classroom->id)
                ->where('student_id', $user->id)
                ->where('status', 'active')
                ->exists();

            if (! $enrolled) {
                return [false, 'You are no longer enrolled in this classroom.'];
            }

            if (in_array($type, ['classroom_material_added', 'classroom_material_updated'], true)) {
                $materialId = isset($data['material_id']) ? (int) $data['material_id'] : null;
                if (! $materialId || ! ClassroomMaterial::query()->where('classroom_id', $classroom->id)->whereKey($materialId)->exists()) {
                    return [false, 'This learning material is no longer available.'];
                }
            }

            if ($type === 'classroom_quiz_published') {
                $assignmentId = isset($data['assignment_id']) ? (int) $data['assignment_id'] : null;
                $exists = $assignmentId && Assignment::query()
                    ->where('classroom_id', $classroom->id)
                    ->whereNotNull('published_at')
                    ->whereIn('status', ['active', 'closed'])
                    ->whereKey($assignmentId)
                    ->exists();
                if (! $exists) {
                    return [false, 'This quiz is no longer available.'];
                }
            }

            return [true, null];
        }

        if ($type === 'classroom_student_joined' || $type === 'classroom_quiz_completed') {
            if (! $classroomId) {
                return [false, 'This classroom is no longer available.'];
            }

            $classroom = Classroom::query()->where('teacher_id', $user->id)->find($classroomId);
            if (! $classroom) {
                return [false, 'This classroom is no longer available.'];
            }

            if ($type === 'classroom_quiz_completed') {
                $assignmentId = isset($data['assignment_id']) ? (int) $data['assignment_id'] : null;
                if (! $assignmentId || ! Assignment::query()->where('teacher_id', $user->id)->whereKey($assignmentId)->exists()) {
                    return [false, 'This quiz is no longer available.'];
                }
            }

            return [true, null];
        }

        return [true, null];
    }

    private function serialize(DatabaseNotification $notification): array
    {
        $data = is_array($notification->data) ? $notification->data : [];

        return [
            'id' => $notification->id,
            'type' => $notification->type,
            'title' => (string) ($data['title'] ?? 'Notification'),
            'message' => (string) ($data['message'] ?? ''),
            'classroom_id' => $data['classroom_id'] ?? null,
            'classroom_name' => $data['classroom_name'] ?? null,
            'material_id' => $data['material_id'] ?? null,
            'assignment_id' => $data['assignment_id'] ?? null,
            'action_url' => $data['action_url'] ?? null,
            'read_at' => $notification->read_at?->toISOString(),
            'created_at' => $notification->created_at?->toISOString(),
        ];
    }
}
