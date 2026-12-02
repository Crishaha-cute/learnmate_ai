<?php

namespace App\Http\Controllers;

use App\Models\StudyMaterial;
use App\Services\LearningActivityRecorder;
use App\Services\MaterialTextExtractor;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class StudyMaterialController extends Controller
{
    private function protectedRules(): array
    {
        return array_fill_keys(['id', 'user_id', 'file_path', 'file_size', 'mime_type', 'original_filename', 'extraction_status', 'extraction_error', 'created_at', 'updated_at'], ['missing']);
    }

    private function subjectRule(Request $request): array
    {
        return ['nullable', 'integer', Rule::exists('subjects', 'id')->where('user_id', $request->user()->id)];
    }

    private function lockSubject(Request $request, ?int $id): void
    {
        if ($id && ! $request->user()->subjects()->whereKey($id)->lockForUpdate()->first()) {
            throw ValidationException::withMessages(['subject_id' => 'Choose one of your own subjects.']);
        }
    }

    public function index(Request $request)
    {
        $data = $request->validate([
            'search' => ['nullable', 'string', 'max:200'], 'text' => ['nullable', 'string', 'max:200'],
            'subject_id' => $this->subjectRule($request), 'type' => ['nullable', Rule::in(['pdf', 'txt', 'pptx', 'docx', 'note'])],
            'sort' => ['nullable', Rule::in(['newest', 'oldest', 'title', 'title_desc'])],
            'page' => ['nullable', 'integer', 'min:1'], 'per_page' => ['nullable', 'integer', 'between:1,100'],
        ]);
        $query = $request->user()->studyMaterials()->with('subject');
        if (empty($data['text'])) {
            // Ordinary lists never hydrate potentially large private text into memory.
            $query->select(['id', 'user_id', 'subject_id', 'title', 'type', 'original_filename', 'mime_type', 'file_size', 'extraction_status', 'extraction_error', 'created_at', 'updated_at']);
        }
        if (! empty($data['search'])) {
            $query->where('title', 'like', '%'.$data['search'].'%');
        }
        if (! empty($data['text'])) {
            $query->where(function ($q) use ($data) {
                $q->where('title', 'like', '%'.$data['text'].'%')->orWhere('content', 'like', '%'.$data['text'].'%');
            });
        }
        if (! empty($data['subject_id'])) {
            $query->where('subject_id', $data['subject_id']);
        }
        if (! empty($data['type'])) {
            $query->where('type', $data['type']);
        }
        [$column, $direction] = match ($data['sort'] ?? 'newest') {
            'oldest' => ['created_at', 'asc'], 'title' => ['title', 'asc'], 'title_desc' => ['title', 'desc'], default => ['created_at', 'desc'],
        };
        $page = $query->orderBy($column, $direction)->orderBy('id', $direction)->paginate($data['per_page'] ?? 12);
        $items = $page->getCollection()->map(function (StudyMaterial $material) use ($data) {
            $item = $material->apiData();
            if (! empty($data['text'])) {
                $item['excerpt'] = mb_substr($material->content ?? '', 0, 1800);
            }

            return $item;
        });

        return response()->json(['data' => $items, 'meta' => ['current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'per_page' => $page->perPage(), 'total' => $page->total()]]);
    }

    public function store(Request $request, MaterialTextExtractor $extractor)
    {
        $data = $request->validate([
            ...$this->protectedRules(), 'title' => ['required', 'string', 'max:200'],
            'type' => ['required', Rule::in(['pdf', 'txt', 'pptx', 'docx', 'note'])], 'subject_id' => $this->subjectRule($request),
            'content' => $request->input('type') === 'note' ? ['required', 'string', 'max:100000'] : ['missing'],
            'file' => $request->input('type') === 'note' ? ['missing'] : ['required', 'file', 'min:0.001', 'max:10240'],
        ]);
        $attributes = ['title' => $data['title'], 'type' => $data['type'], 'subject_id' => $data['subject_id'] ?? null];
        $file = $request->file('file');
        if ($file) {
            $extension = strtolower($file->getClientOriginalExtension());
            $mime = (new \finfo(FILEINFO_MIME_TYPE))->file($file->getRealPath()) ?: 'application/octet-stream';
            if ($extension !== $data['type'] || ! $extractor->isValidMimeForExtension($data['type'], $mime)) {
                throw ValidationException::withMessages(['file' => 'The document contents must match a PDF, PPTX, DOCX, or plain UTF-8 TXT file.']);
            }
            $attributes += $extractor->extract($file, $data['type']);
            $filename = mb_scrub(preg_replace('/[\x00-\x1F\x7F\\\\\/]/', '_', $file->getClientOriginalName()), 'UTF-8');
            $attributes += ['original_filename' => mb_substr($filename, 0, 200), 'mime_type' => $extractor->canonicalMimeForExtension($data['type']), 'file_size' => $file->getSize()];
        } else {
            $attributes += ['content' => $data['content'], 'extraction_status' => 'complete'];
        }
        $path = null;
        try {
            if ($file) {
                $path = $request->user()->id.'/'.Str::uuid().'.'.$data['type'];
                if (! Storage::disk('materials')->putFileAs(dirname($path), $file, basename($path))) {
                    throw new \RuntimeException('Storage failed');
                }
                $attributes['file_path'] = $path;
            }
            $material = DB::transaction(function () use ($request, $attributes) {
                $this->lockSubject($request, $attributes['subject_id']);

                $material = $request->user()->studyMaterials()->create($attributes);
                if (in_array($material->type, ['pdf', 'txt', 'pptx', 'docx'], true)) {
                    app(LearningActivityRecorder::class)->dailyTask($request->user(), 'add-material');
                }

                return $material;
            });
        } catch (\Throwable $exception) {
            if ($path) {
                try {
                    if (! Storage::disk('materials')->delete($path)) {
                        throw new \RuntimeException('Cleanup failed');
                    }
                } catch (\Throwable) {
                    Log::warning('Material upload cleanup requires administrator attention.');
                }
            }
            if ($exception instanceof ValidationException) {
                throw $exception;
            }

            return response()->json(['message' => 'Your material could not be saved. Please try again.'], 503);
        }

        return response()->json(['data' => $material->load('subject')->apiData(true)], 201);
    }

    public function show(Request $request, string $material)
    {
        return response()->json(['data' => $request->user()->studyMaterials()->with('subject')->findOrFail($material)->apiData(true)]);
    }

    public function update(Request $request, string $material)
    {
        $record = $request->user()->studyMaterials()->findOrFail($material);
        $data = $request->validate([
            ...$this->protectedRules(), 'type' => ['missing'], 'file' => ['missing'],
            'title' => ['sometimes', 'required', 'string', 'max:200'], 'subject_id' => ['sometimes', ...$this->subjectRule($request)],
            'content' => $record->type === 'note' ? ['sometimes', 'required', 'string', 'max:100000'] : ['missing'],
        ]);
        try {
            $record = DB::transaction(function () use ($request, $material, $data) {
                $record = $request->user()->studyMaterials()->lockForUpdate()->findOrFail($material);
                if (array_key_exists('subject_id', $data)) {
                    $this->lockSubject($request, $data['subject_id']);
                }
                $record->update($data);

                return $record;
            });
        } catch (ValidationException|ModelNotFoundException $exception) {
            throw $exception;
        } catch (\Throwable) {
            // Do not log SQL exceptions: bound parameters can contain private notes.
            return response()->json(['message' => 'Your changes could not be saved. Please try again.'], 503);
        }

        return response()->json(['data' => $record->load('subject')->apiData(true)]);
    }

    public function file(Request $request, string $material, MaterialTextExtractor $extractor)
    {
        $record = $request->user()->studyMaterials()->findOrFail($material);
        abort_unless($record->file_path, 404);
        $disk = Storage::disk('materials');
        abort_unless($disk->exists($record->file_path), 404, 'This file is unavailable.');

        $contentType = $record->type === 'txt'
            ? 'text/plain; charset=UTF-8'
            : ($record->mime_type ?: $extractor->canonicalMimeForExtension($record->type));

        return $disk->download($record->file_path, $record->original_filename, [
            'Content-Type' => $contentType,
            'X-Content-Type-Options' => 'nosniff', 'Cache-Control' => 'private, no-store',
            'Content-Security-Policy' => "sandbox; default-src 'none'",
        ]);
    }

    public function destroy(Request $request, string $material)
    {
        $original = null;
        $trash = null;
        $disk = Storage::disk('materials');
        try {
            DB::transaction(function () use ($request, $material, $disk, &$original, &$trash) {
                $record = $request->user()->studyMaterials()->lockForUpdate()->findOrFail($material);
                if ($record->file_path && $disk->exists($record->file_path)) {
                    $original = $record->file_path;
                    $trash = '_trash/'.Str::uuid();
                    if (! $disk->move($original, $trash)) {
                        throw new \RuntimeException('File could not be staged for deletion');
                    }
                }
                $record->delete();
            });
        } catch (\Throwable $exception) {
            try {
                if ($original && $trash && $disk->exists($trash) && ! $disk->move($trash, $original)) {
                    throw new \RuntimeException('Restore failed');
                }
            } catch (\Throwable) {
                Log::error('Material deletion rollback requires administrator attention.');
            }
            if ($exception instanceof ModelNotFoundException) {
                throw $exception;
            }

            return response()->json(['message' => 'The material could not be deleted. Please try again.'], 503);
        }
        if ($trash) {
            try {
                if (! $disk->delete($trash)) {
                    throw new \RuntimeException('Cleanup failed');
                }
            } catch (\Throwable) {
                Log::warning('Material trash cleanup requires administrator attention.');
            }
        }

        return response()->noContent();
    }
}
