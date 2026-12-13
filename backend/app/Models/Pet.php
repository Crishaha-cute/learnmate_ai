<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['species', 'name'])]
class Pet extends Model
{
    public const SPECIES = ['cat', 'dog', 'fox', 'dragon', 'rabbit', 'owl'];

    protected $attributes = ['level' => 1, 'xp' => 0];

    protected function casts(): array
    {
        return ['level' => 'integer', 'xp' => 'integer'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function equippedAccessories(): HasMany
    {
        return $this->hasMany(PetEquippedAccessory::class);
    }
}
