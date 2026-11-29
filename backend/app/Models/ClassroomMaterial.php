<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ClassroomMaterial extends Model
{
    protected $fillable = [
        'classroom_id',
        'uploaded_by',
        'title',
        'description',
        'file_path',
        'original_filename',
        'file_type',
        'mime_type',
        'file_size',
        'extracted_text',
        'extraction_status',
        'extraction_error',
    ];

    protected function casts(): array
    {
        return [
            'file_size' => 'integer',
        ];
    }

    public function classroom(): BelongsTo
    {
        return $this->belongsTo(Classroom::class);
    }

    public function uploader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploaded_by');
    }
}
