<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['client_id', 'deck_id', 'deck_title', 'front', 'back'])]
class Flashcard extends Model
{
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function apiData(): array
    {
        return [
            'id' => $this->client_id,
            'deckId' => $this->deck_id,
            'deckTitle' => $this->deck_title,
            'front' => $this->front,
            'back' => $this->back,
            'createdAt' => $this->created_at->toISOString(),
            'synced' => true,
        ];
    }
}
