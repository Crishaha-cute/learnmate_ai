<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class UserPetAccessory extends Model
{
    protected $fillable = [
        'user_id',
        'accessory_id',
        'purchased_price',
        'purchased_at',
    ];

    protected function casts(): array
    {
        return [
            'purchased_price' => 'integer',
            'purchased_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function accessory(): BelongsTo
    {
        return $this->belongsTo(PetAccessory::class, 'accessory_id');
    }
}
