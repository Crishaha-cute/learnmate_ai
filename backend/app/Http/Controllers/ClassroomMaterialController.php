<?php

namespace App\Http\Controllers;

use App\Models\Classroom;
use App\Models\ClassroomEnrollment;
use App\Models\ClassroomMaterial;
use App\Models\User;
use App\Services\MaterialTextExtractor;
use App\Services\NotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

class ClassroomMaterialController extends Controller
{
    private const ALLOWED_TYPES = ['pdf', 'pptx', 'docx', 'txt'];

    public function index(Request $request, int $id): JsonResponse
    {
        $classroom = Classroom::findOrFail($id);
        $this->authorizeClassroomRead($request->user(), $classroom);

        $data = $request->validate([
            'search' => ['nullable', 'string', 'max:200'],
            'type' => ['nullable', Rule::in(self::ALLOWED_TYPES)],
        ]);

        $query = ClassroomMaterial::query()
            ->where('classroom_id', $classroom->id)
            ->select([
                'id', 'classroom_id', 'uploaded_by', 'title', 'description',
                'original_filename', 'file_type', 'mime_type', 'file_size',
                'extraction_status', 'extraction_error', 'created_at', 'updated_at',
            ])
            ->with('uploader:id,name,display_name');

        if (! empty($data['type'])) {
            $query->where('file_type', $data['type']);
        }

        if (! empty($data['search'])) {
            $like = '%'.addcslashes(trim($data['search']), '%_\\').'%';
            $query->where(function ($q) use ($like) {
                $q->where('title', 'like', $like)
                    ->orWhere('description', 'like', $like)
                    ->orWhere('original_filename', 'like', $like);
            });
        }

        $materials = $query
            ->latest('created_at')
            ->get()
            ->map(fn (ClassroomMaterial $m) => $this->serializeMaterial($m));

        return response()->json([
            'classroom' => [
                'id' => $classroom->id,
                'name' => $classroom->name,
                'subject' => $classroom->subject,
                'section' => $classroom->section,
            ],
            'materials' => $materials->values(),
        ]);
    }

    public function store(Request $request, int $id, MaterialTextExtractor $extractor, NotificationService $notifications): JsonResponse
    {
        $classroom = Classroom::query()
            ->where('teacher_id', $request->user()->id)
            ->findOrFail($id);

        $data = $request->validate([
            'title' => ['required', 'string', 'max:200'],
            'description' => ['nullable', 'string', 'max:2000'],
            'file' => ['required', 'file', 'min:0.001', 'max:20480'],
        ]);

        $file = $request->file('file');
        $extension = strtolower($file->getClientOriginalExtension());
        if (! in_array($extension, self::ALLOWED_TYPES, true)) {
            throw ValidationException::withMessages([
                'file' => ['Only PDF, PPTX, DOCX, and TXT files are supported.'],
            ]);
        }

        $detectedMime = (new \finfo(FILEINFO_MIME_TYPE))->file($file->getRealPath()) ?: 'application/octet-stream';
        if (! $extractor->isValidMimeForExtension($extension, $detectedMime)) {
            throw ValidationException::withMessages([
                'file' => ['The uploaded file content does not match the selected file format.'],
            ]);
        }

        // Safely extract text without blocking normal uploads if extraction encounters a non-fatal issue.
        $extracted = ['content' => null, 'extraction_status' => 'pending', 'extraction_error' => null];
        try {
            $extracted = $extractor->extract($file, $extension);
        } catch (ValidationException $e) {
            if ($extension === 'txt') {
                throw $e;
            }
            $extracted = [
                'content' => null,
                'extraction_status' => 'failed',
                'extraction_error' => 'Text could not be extracted automatically, but the file was saved.',
            ];
        } catch (\Throwable) {
            $extracted = [
                'content' => null,
                'extraction_status' => 'failed',
                'extraction_error' => 'Text extraction failed, but the file was saved.',
            ];
        }

        $safeFilename = mb_scrub(preg_replace('/[\x00-\x1F\x7F\\\\\/]/', '_', $file->getClientOriginalName()), 'UTF-8');
        $safeFilename = mb_substr($safeFilename !== '' ? $safeFilename : "material.{$extension}", 0, 200);
        $canonicalMime = $extractor->canonicalMimeForExtension($extension);

        $storagePath = Storage::disk('local')->putFileAs(
            "classroom-materials/{$classroom->id}",
            $file,
            Str::uuid().'.'.$extension
        );

        if (! $storagePath) {
            return response()->json(['message' => 'Could not store uploaded file.'], 500);
        }

        try {
            $material = DB::transaction(function () use ($request, $classroom, $data, $storagePath, $safeFilename, $extension, $canonicalMime, $file, $extracted) {
                return ClassroomMaterial::create([
                    'classroom_id' => $classroom->id,
                    'uploaded_by' => $request->user()->id,
                    'title' => trim($data['title']),
                    'description' => isset($data['description']) && trim($data['description']) !== '' ? trim($data['description']) : null,
                    'file_path' => $storagePath,
                    'original_filename' => $safeFilename,
                    'file_type' => $extension,
                    'mime_type' => $canonicalMime,
                    'file_size' => (int) $file->getSize(),
                    'extracted_text' => $extracted['content'] ?? null,
                    'extraction_status' => $extracted['extraction_status'] ?? 'complete',
                    'extraction_error' => $extracted['extraction_error'] ?? null,
                ]);
            });
        } catch (\Throwable $e) {
            if (Storage::disk('local')->exists($storagePath)) {
                Storage::disk('local')->delete($storagePath);
            }
            throw $e;
        }

        $material->load('uploader:id,name,display_name');
        $notifications->notifyClassroomMaterialAdded($classroom, $material);

        return response()->json([
            'message' => 'Material uploaded successfully.',
            'material' => $this->serializeMaterial($material),
        ], 201);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $material = ClassroomMaterial::with(['classroom', 'uploader:id,name,display_name'])->findOrFail($id);
        $this->authorizeClassroomRead($request->user(), $material->classroom);

        return response()->json([
            'material' => $this->serializeMaterial($material, true),
        ]);
    }

    public function download(Request $request, int $id): Response
    {
        $material = ClassroomMaterial::with('classroom')->findOrFail($id);
        $this->authorizeClassroomRead($request->user(), $material->classroom);

        if (! $material->file_path || ! Storage::disk('local')->exists($material->file_path)) {
            return response()->json(['message' => 'File not found in storage.'], 404);
        }

        return Storage::disk('local')->download(
            $material->file_path,
            $material->original_filename,
            [
                'Content-Type' => $material->mime_type,
                'Cache-Control' => 'private, no-store',
                'X-Content-Type-Options' => 'nosniff',
            ]
        );
    }

    public function update(Request $request, int $id, NotificationService $notifications): JsonResponse
    {
        $material = ClassroomMaterial::with(['classroom', 'uploader:id,name,display_name'])->findOrFail($id);
        if (! $material->classroom || $material->classroom->teacher_id !== $request->user()->id) {
            abort(403, 'Forbidden.');
        }

        $data = $request->validate([
            'title' => ['required', 'string', 'max:200'],
            'description' => ['nullable', 'string', 'max:2000'],
        ]);

        $newTitle = trim($data['title']);
        $newDescription = isset($data['description']) && trim($data['description']) !== '' ? trim($data['description']) : null;
        $meaningfulChange = $material->title !== $newTitle || $material->description !== $newDescription;

        $material->update([
            'title' => $newTitle,
            'description' => $newDescription,
        ]);

        if ($meaningfulChange) {
            $notifications->notifyClassroomMaterialUpdated($material->classroom, $material);
        }

        return response()->json([
            'message' => 'Material updated successfully.',
            'material' => $this->serializeMaterial($material),
        ]);
    }

    public function destroy(Request $request, int $id, NotificationService $notifications): Response
    {
        $material = ClassroomMaterial::with('classroom')->findOrFail($id);
        if (! $material->classroom || $material->classroom->teacher_id !== $request->user()->id) {
            abort(403, 'Forbidden.');
        }

        $classroom = $material->classroom;
        $materialId = $material->id;
        $materialTitle = $material->title;
        $filePath = $material->file_path;

        DB::transaction(function () use ($material) {
            $material->delete();
        });

        if ($filePath && Storage::disk('local')->exists($filePath)) {
            Storage::disk('local')->delete($filePath);
        }

        $notifications->notifyClassroomMaterialRemoved($classroom, $materialId, $materialTitle);

        return response()->noContent();
    }

    private function authorizeClassroomRead(User $user, ?Classroom $classroom): void
    {
        if (! $classroom) {
            abort(404);
        }

        if ($user->isTeacher()) {
            if ($classroom->teacher_id !== $user->id) {
                abort(403, 'Forbidden.');
            }
            return;
        }

        if ($classroom->archived_at !== null) {
            abort(403, 'Forbidden.');
        }

        $enrolled = ClassroomEnrollment::query()
            ->where('classroom_id', $classroom->id)
            ->where('student_id', $user->id)
            ->where('status', 'active')
            ->exists();

        if (! $enrolled) {
            abort(403, 'Forbidden.');
        }
    }

    private function serializeMaterial(ClassroomMaterial $material, bool $withPreview = false): array
    {
        $payload = [
            'id' => $material->id,
            'classroom_id' => $material->classroom_id,
            'uploaded_by' => $material->uploaded_by,
            'uploader_name' => $material->uploader?->display_name ?: $material->uploader?->name ?? 'Teacher',
            'title' => $material->title,
            'description' => $material->description,
            'original_filename' => $material->original_filename,
            'file_type' => $material->file_type,
            'mime_type' => $material->mime_type,
            'file_size' => $material->file_size,
            'extraction_status' => $material->extraction_status,
            'extraction_error' => $material->extraction_error,
            'created_at' => $material->created_at?->toISOString(),
            'updated_at' => $material->updated_at?->toISOString(),
        ];

        if ($withPreview) {
            $payload['has_extracted_text'] = filled($material->extracted_text);
            $payload['text_preview'] = $material->extracted_text
                ? mb_substr($material->extracted_text, 0, 1200)
                : null;
        }

        return $payload;
    }
}
