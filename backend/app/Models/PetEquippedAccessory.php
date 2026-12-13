<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PetEquippedAccessory extends Model
{
    protected $fillable = [
        'pet_id',
        'category',
        'accessory_id',
    ];

    public function pet(): BelongsTo
    {
        return $this->belongsTo(Pet::class);
    }

    public function accessory(): BelongsTo
    {
        return $this->belongsTo(PetAccessory::class, 'accessory_id');
    }
}
