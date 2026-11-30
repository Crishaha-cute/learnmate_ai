<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Assignment extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'classroom_id',
        'teacher_id',
        'classroom_material_id',
        'generated_quiz_id',
        'title',
        'instructions',
        'type',
        'status',
        'difficulty',
        'question_types',
        'question_count',
        'time_limit_minutes',
        'allowed_attempts',
        'shuffle_questions',
        'shuffle_choices',
        'starts_at',
        'due_at',
        'published_at',
        'closed_at',
    ];

    protected function casts(): array
    {
        return [
            'question_types' => 'array',
            'question_count' => 'integer',
            'time_limit_minutes' => 'integer',
            'allowed_attempts' => 'integer',
            'shuffle_questions' => 'boolean',
            'shuffle_choices' => 'boolean',
            'starts_at' => 'datetime',
            'due_at' => 'datetime',
            'published_at' => 'datetime',
            'closed_at' => 'datetime',
        ];
    }

    public function classroom(): BelongsTo
    {
        return $this->belongsTo(Classroom::class);
    }

    public function teacher(): BelongsTo
    {
        return $this->belongsTo(User::class, 'teacher_id');
    }

    public function classroomMaterial(): BelongsTo
    {
        return $this->belongsTo(ClassroomMaterial::class);
    }

    public function quiz(): BelongsTo
    {
        return $this->belongsTo(GeneratedQuiz::class, 'generated_quiz_id');
    }

    public function submissions(): HasMany
    {
        return $this->hasMany(AssignmentSubmission::class);
    }

    public function attempts(): HasMany
    {
        return $this->hasMany(LearningSession::class, 'assignment_id');
    }
}
