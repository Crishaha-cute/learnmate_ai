<?php

namespace App\Services;

use App\Models\PetAccessory;

class PetAccessoryCatalog
{
    public static function definitions(): array
    {
        return [
            // ── Headwear ──
            [
                'id' => 'cozy_beanie',
                'name' => 'Cozy Beanie',
                'description' => 'A soft lavender knit beanie for late-night study sessions.',
                'category' => 'headwear',
                'image_url' => '/accessories/cozy_beanie.webp',
                'price' => 30,
                'rarity' => 'Common',
            ],
            [
                'id' => 'baseball_cap',
                'name' => 'Scholar Cap',
                'description' => 'A crisp sporty cap with an embroidered study crest.',
                'category' => 'headwear',
                'image_url' => '/accessories/baseball_cap.webp',
                'price' => 35,
                'rarity' => 'Common',
            ],
            [
                'id' => 'beret_hat',
                'name' => 'Artist Beret',
                'description' => 'A charming plum beret for creative note-takers.',
                'category' => 'headwear',
                'image_url' => '/accessories/beret_hat.webp',
                'price' => 65,
                'rarity' => 'Rare',
            ],
            [
                'id' => 'wizard_hat',
                'name' => 'Starlight Wizard Hat',
                'description' => 'A pointed midnight hat dusted with golden constellations.',
                'category' => 'headwear',
                'image_url' => '/accessories/wizard_hat.webp',
                'price' => 120,
                'rarity' => 'Epic',
            ],
            [
                'id' => 'golden_crown',
                'name' => 'Royal Golden Crown',
                'description' => 'A gleaming jeweled crown reserved for top scholars.',
                'category' => 'headwear',
                'image_url' => '/accessories/golden_crown.webp',
                'price' => 220,
                'rarity' => 'Legendary',
            ],

            // ── Hair Accessories ──
            [
                'id' => 'pink_bow',
                'name' => 'Velvet Bow',
                'description' => 'A sweet pastel pink bow that sits neatly by the ear.',
                'category' => 'hair',
                'image_url' => '/accessories/pink_bow.webp',
                'price' => 25,
                'rarity' => 'Common',
            ],
            [
                'id' => 'daisy_flower',
                'name' => 'Meadow Daisy',
                'description' => 'A cheerful white daisy with a sunny golden center.',
                'category' => 'hair',
                'image_url' => '/accessories/daisy_flower.webp',
                'price' => 30,
                'rarity' => 'Common',
            ],
            [
                'id' => 'star_clips',
                'name' => 'Twin Star Clips',
                'description' => 'Sparkly celestial hair clips that catch the light.',
                'category' => 'hair',
                'image_url' => '/accessories/star_clips.webp',
                'price' => 55,
                'rarity' => 'Rare',
            ],
            [
                'id' => 'cherry_ribbon',
                'name' => 'Silk Ribbon',
                'description' => 'An elegant crimson silk ribbon with flowing tails.',
                'category' => 'hair',
                'image_url' => '/accessories/cherry_ribbon.webp',
                'price' => 95,
                'rarity' => 'Epic',
            ],

            // ── Face Accessories ──
            [
                'id' => 'round_glasses',
                'name' => 'Study Glasses',
                'description' => 'Classic round tortoiseshell frames for focused reading.',
                'category' => 'face',
                'image_url' => '/accessories/round_glasses.webp',
                'price' => 30,
                'rarity' => 'Common',
            ],
            [
                'id' => 'cool_shades',
                'name' => 'Star Sunglasses',
                'description' => 'Tinted shades for a cool, confident study break.',
                'category' => 'face',
                'image_url' => '/accessories/cool_shades.webp',
                'price' => 60,
                'rarity' => 'Rare',
            ],
            [
                'id' => 'masquerade_mask',
                'name' => 'Velvet Mask',
                'description' => 'A mysterious violet masquerade mask trimmed in gold.',
                'category' => 'face',
                'image_url' => '/accessories/masquerade_mask.webp',
                'price' => 110,
                'rarity' => 'Epic',
            ],
            [
                'id' => 'monocle_gold',
                'name' => 'Golden Monocle',
                'description' => 'A distinguished gilded monocle with a delicate chain.',
                'category' => 'face',
                'image_url' => '/accessories/monocle_gold.webp',
                'price' => 180,
                'rarity' => 'Legendary',
            ],

            // ── Neck Accessories ──
            [
                'id' => 'striped_scarf',
                'name' => 'Cozy Scarf',
                'description' => 'A warm striped scarf in LearnMate violet and cream.',
                'category' => 'neck',
                'image_url' => '/accessories/striped_scarf.webp',
                'price' => 35,
                'rarity' => 'Common',
            ],
            [
                'id' => 'dapper_bowtie',
                'name' => 'Dapper Bow Tie',
                'description' => 'A crisp midnight-blue bow tie for quiz presentations.',
                'category' => 'neck',
                'image_url' => '/accessories/dapper_bowtie.webp',
                'price' => 55,
                'rarity' => 'Rare',
            ],
            [
                'id' => 'pearl_necklace',
                'name' => 'Pearl Collar',
                'description' => 'Lustrous pearls strung with a tiny star charm.',
                'category' => 'neck',
                'image_url' => '/accessories/pearl_necklace.webp',
                'price' => 105,
                'rarity' => 'Epic',
            ],
            [
                'id' => 'royal_medallion',
                'name' => 'Scholar Medallion',
                'description' => 'A ceremonial gold medallion on a royal purple ribbon.',
                'category' => 'neck',
                'image_url' => '/accessories/royal_medallion.webp',
                'price' => 190,
                'rarity' => 'Legendary',
            ],

            // ── Back Accessories ──
            [
                'id' => 'study_backpack',
                'name' => 'Adventure Backpack',
                'description' => 'A cute mint backpack packed with flashcards and pens.',
                'category' => 'back',
                'image_url' => '/accessories/study_backpack.webp',
                'price' => 45,
                'rarity' => 'Common',
            ],
            [
                'id' => 'hero_cape',
                'name' => 'Crimson Hero Cape',
                'description' => 'A flowing red cape for conquering tough exam chapters.',
                'category' => 'back',
                'image_url' => '/accessories/hero_cape.webp',
                'price' => 85,
                'rarity' => 'Rare',
            ],
            [
                'id' => 'fairy_wings',
                'name' => 'Iridescent Fairy Wings',
                'description' => 'Translucent pastel wings with delicate shimmer veins.',
                'category' => 'back',
                'image_url' => '/accessories/fairy_wings.webp',
                'price' => 145,
                'rarity' => 'Epic',
            ],
            [
                'id' => 'celestial_wings',
                'name' => 'Celestial Angel Wings',
                'description' => 'Radiant feathered wings tipped in pure starlight gold.',
                'category' => 'back',
                'image_url' => '/accessories/celestial_wings.webp',
                'price' => 260,
                'rarity' => 'Legendary',
            ],

            // ── Special Effects ──
            [
                'id' => 'golden_sparkles',
                'name' => 'Golden Sparkles',
                'description' => 'Twinkling golden stars that orbit gently around your pet.',
                'category' => 'effect',
                'image_url' => '/accessories/golden_sparkles.webp',
                'price' => 75,
                'rarity' => 'Rare',
            ],
            [
                'id' => 'floating_hearts',
                'name' => 'Happy Hearts Aura',
                'description' => 'Warm floating hearts showing your companion’s affection.',
                'category' => 'effect',
                'image_url' => '/accessories/floating_hearts.webp',
                'price' => 130,
                'rarity' => 'Epic',
            ],
            [
                'id' => 'cosmic_aura',
                'name' => 'Cosmic Starlight Aura',
                'description' => 'A luminous nebula halo of stardust and amethyst light.',
                'category' => 'effect',
                'image_url' => '/accessories/cosmic_aura.webp',
                'price' => 250,
                'rarity' => 'Legendary',
            ],
        ];
    }

    public static function ensureSeeded(): void
    {
        if (PetAccessory::query()->count() >= count(self::definitions())) {
            return;
        }
        self::seed();
    }

    public static function seed(): void
    {
        foreach (self::definitions() as $item) {
            $layerOrder = PetAccessory::CATEGORIES[$item['category']]['layer_order'] ?? 10;
            PetAccessory::query()->updateOrCreate(
                ['id' => $item['id']],
                [
                    'name' => $item['name'],
                    'description' => $item['description'],
                    'category' => $item['category'],
                    'image_url' => $item['image_url'],
                    'price' => $item['price'],
                    'rarity' => $item['rarity'],
                    'layer_order' => $layerOrder,
                    'is_active' => true,
                ]
            );
        }
    }
}
