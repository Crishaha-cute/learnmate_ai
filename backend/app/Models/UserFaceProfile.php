<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class UserFaceProfile extends Model
{
    protected $fillable = [
        'user_id',
        'encrypted_template',
        'encryption_version',
        'consented_at',
    ];

    protected $hidden = [
        'encrypted_template',
    ];

    protected function casts(): array
    {
        return [
            'consented_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
