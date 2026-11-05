<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['title', 'subject_id', 'type', 'original_filename', 'file_path', 'mime_type', 'file_size', 'content', 'extraction_status', 'extraction_error'])]
#[Hidden(['file_path', 'user_id'])]
class StudyMaterial extends Model
{
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function subject(): BelongsTo
    {
        return $this->belongsTo(Subject::class);
    }

    protected function casts(): array
    {
        return ['file_size' => 'integer'];
    }

    // Explicit serialization prevents private filesystem paths and owner IDs escaping.
    public function apiData(bool $withContent = false): array
    {
        $data = $this->only(['id', 'title', 'type', 'subject_id', 'original_filename', 'mime_type', 'file_size', 'extraction_status', 'extraction_error', 'created_at', 'updated_at']);
        $data['subject'] = $this->subject ? $this->subject->only(['id', 'name']) : null;
        if ($withContent) {
            $data['content'] = $this->content;
        }

        return $data;
    }
}
