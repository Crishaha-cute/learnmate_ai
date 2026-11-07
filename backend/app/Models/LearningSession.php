<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class LearningSession extends Model
{
    use HasUuids;

    protected $guarded = ['id', 'user_id'];

    protected function casts(): array
    {
        return ['started_at' => 'immutable_datetime', 'revealed_at' => 'immutable_datetime', 'completed_at' => 'immutable_datetime', 'result' => 'array', 'progress' => 'array'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
