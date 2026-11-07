<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class GeneratedQuiz extends Model
{
    use HasUuids;

    protected $guarded = ['id', 'user_id'];
    protected $hidden = ['questions', 'user_id'];

    protected function casts(): array
    {
        return ['formats' => 'array', 'questions' => 'array'];
    }
}
