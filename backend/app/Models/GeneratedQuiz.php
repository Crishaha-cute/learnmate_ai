<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class GeneratedQuiz extends Model
{
    use HasUuids;

    protected $guarded = ['id', 'user_id'];
    protected $hidden = ['questions', 'user_id'];

    protected function casts(): array
    {
        return ['formats' => 'array', 'questions' => 'array'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function classroom(): BelongsTo
    {
        return $this->belongsTo(Classroom::class);
    }

    public function classroomMaterial(): BelongsTo
    {
        return $this->belongsTo(ClassroomMaterial::class);
    }

    public function attempts(): HasMany
    {
        return $this->hasMany(LearningSession::class, 'source_id')
            ->where('activity_type', 'generated_quiz');
    }
}
