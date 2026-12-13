<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PetAccessory extends Model
{
    public const CATEGORIES = [
        'headwear' => ['label' => 'Headwear', 'description' => 'Hats, crowns, beanies & wizard hats', 'layer_order' => 40],
        'hair' => ['label' => 'Hair Accessories', 'description' => 'Bows, ribbons, flowers & hair clips', 'layer_order' => 30],
        'face' => ['label' => 'Face Accessories', 'description' => 'Glasses, sunglasses & masks', 'layer_order' => 20],
        'neck' => ['label' => 'Neck Accessories', 'description' => 'Scarves, necklaces & bow ties', 'layer_order' => 10],
        'back' => ['label' => 'Back Accessories', 'description' => 'Wings, capes & backpacks', 'layer_order' => -1],
        'effect' => ['label' => 'Special Effects', 'description' => 'Sparkles, magical auras & glows', 'layer_order' => 50],
    ];

    public const RARITIES = ['Common', 'Rare', 'Epic', 'Legendary'];

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'name',
        'description',
        'category',
        'image_url',
        'price',
        'rarity',
        'layer_order',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'price' => 'integer',
            'layer_order' => 'integer',
            'is_active' => 'boolean',
        ];
    }
}
