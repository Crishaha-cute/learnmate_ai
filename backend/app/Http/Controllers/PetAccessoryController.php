<?php

namespace App\Http\Controllers;

use App\Models\Pet;
use App\Models\PetAccessory;
use App\Models\PetEquippedAccessory;
use App\Models\User;
use App\Models\UserPetAccessory;
use App\Services\PetAccessoryCatalog;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class PetAccessoryController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        PetAccessoryCatalog::ensureSeeded();

        return response()->json([
            'data' => $this->buildPayload($request->user()),
        ]);
    }

    public function purchase(Request $request): JsonResponse
    {
        PetAccessoryCatalog::ensureSeeded();

        $data = $request->validate([
            'accessory_id' => ['required', 'string', 'max:64'],
            'price' => ['missing'],
            'coins' => ['missing'],
            'user_id' => ['missing'],
            'purchased_price' => ['missing'],
        ]);

        $accessory = PetAccessory::query()
            ->where('id', $data['accessory_id'])
            ->where('is_active', true)
            ->first();

        if (! $accessory) {
            throw ValidationException::withMessages([
                'accessory_id' => 'That accessory could not be found in the shop.',
            ]);
        }

        try {
            $result = DB::transaction(function () use ($request, $accessory) {
                $user = User::query()->whereKey($request->user()->id)->lockForUpdate()->firstOrFail();

                if (! $user->pet()->exists()) {
                    return ['status' => 404, 'message' => 'Choose and name a pet companion before buying accessories.'];
                }

                $alreadyOwned = UserPetAccessory::query()
                    ->where('user_id', $user->id)
                    ->where('accessory_id', $accessory->id)
                    ->exists();

                if ($alreadyOwned) {
                    return ['status' => 409, 'message' => 'You already own this accessory.'];
                }

                if ((int) $user->coins < (int) $accessory->price) {
                    $needed = (int) $accessory->price - (int) $user->coins;
                    throw ValidationException::withMessages([
                        'coins' => "You need {$needed} more coins to buy {$accessory->name}. Keep studying to earn more!",
                    ]);
                }

                $user->decrement('coins', $accessory->price);

                UserPetAccessory::query()->create([
                    'user_id' => $user->id,
                    'accessory_id' => $accessory->id,
                    'purchased_price' => $accessory->price,
                    'purchased_at' => now(),
                ]);

                return [
                    'status' => 200,
                    'message' => "Purchased {$accessory->name}!",
                    'user' => $user->fresh(),
                ];
            });
        } catch (UniqueConstraintViolationException) {
            return response()->json(['message' => 'You already own this accessory.'], 409);
        }

        if ($result['status'] !== 200) {
            return response()->json(['message' => $result['message']], $result['status']);
        }

        return response()->json([
            'message' => $result['message'],
            'data' => $this->buildPayload($result['user']),
        ]);
    }

    public function equip(Request $request): JsonResponse
    {
        PetAccessoryCatalog::ensureSeeded();

        $data = $request->validate([
            'accessory_id' => ['required', 'string', 'max:64'],
            'pet_id' => ['missing'],
            'user_id' => ['missing'],
        ]);

        $accessory = PetAccessory::query()
            ->where('id', $data['accessory_id'])
            ->where('is_active', true)
            ->first();

        if (! $accessory) {
            throw ValidationException::withMessages([
                'accessory_id' => 'That accessory does not exist.',
            ]);
        }

        $user = $request->user();
        $pet = $user->pet()->first();
        if (! $pet) {
            return response()->json(['message' => 'Choose and name a pet companion first.'], 404);
        }

        $owned = UserPetAccessory::query()
            ->where('user_id', $user->id)
            ->where('accessory_id', $accessory->id)
            ->exists();

        if (! $owned) {
            return response()->json(['message' => 'Purchase this accessory before equipping it.'], 403);
        }

        DB::transaction(function () use ($pet, $accessory) {
            PetEquippedAccessory::query()->updateOrCreate(
                ['pet_id' => $pet->id, 'category' => $accessory->category],
                ['accessory_id' => $accessory->id]
            );
        });

        return response()->json([
            'message' => "Equipped {$accessory->name}!",
            'data' => $this->buildPayload($user->fresh()),
        ]);
    }

    public function unequip(Request $request): JsonResponse
    {
        $categories = array_keys(PetAccessory::CATEGORIES);

        $data = $request->validate([
            'category' => ['nullable', 'string', Rule::in($categories)],
            'accessory_id' => ['nullable', 'string', 'max:64'],
        ]);

        if (empty($data['category']) && empty($data['accessory_id'])) {
            throw ValidationException::withMessages([
                'category' => 'Specify a category or accessory_id to unequip.',
            ]);
        }

        $user = $request->user();
        $pet = $user->pet()->first();
        if (! $pet) {
            return response()->json(['message' => 'Choose and name a pet companion first.'], 404);
        }

        $query = PetEquippedAccessory::query()->where('pet_id', $pet->id);
        if (! empty($data['category'])) {
            $query->where('category', $data['category']);
        }
        if (! empty($data['accessory_id'])) {
            $query->where('accessory_id', $data['accessory_id']);
        }
        $query->delete();

        return response()->json([
            'message' => 'Accessory unequipped.',
            'data' => $this->buildPayload($user->fresh()),
        ]);
    }

    public function syncEquipped(Request $request): JsonResponse
    {
        PetAccessoryCatalog::ensureSeeded();

        $categories = array_keys(PetAccessory::CATEGORIES);
        $rules = [
            'equipped' => ['required', 'array'],
        ];
        foreach ($categories as $category) {
            $rules["equipped.{$category}"] = ['nullable', 'string', 'max:64'];
        }

        $data = $request->validate($rules);

        $user = $request->user();
        $pet = $user->pet()->first();
        if (! $pet) {
            return response()->json(['message' => 'Choose and name a pet companion first.'], 404);
        }

        $requestedIds = collect($data['equipped'])
            ->only($categories)
            ->filter(fn ($id) => is_string($id) && $id !== '')
            ->all();

        $accessories = PetAccessory::query()
            ->whereIn('id', array_values($requestedIds))
            ->where('is_active', true)
            ->get()
            ->keyBy('id');

        $ownedIds = UserPetAccessory::query()
            ->where('user_id', $user->id)
            ->whereIn('accessory_id', array_values($requestedIds))
            ->pluck('accessory_id')
            ->all();

        foreach ($requestedIds as $category => $accessoryId) {
            $acc = $accessories->get($accessoryId);
            if (! $acc || $acc->category !== $category) {
                throw ValidationException::withMessages([
                    "equipped.{$category}" => "Invalid accessory for {$category} slot.",
                ]);
            }
            if (! in_array($accessoryId, $ownedIds, true)) {
                return response()->json(['message' => "You must own {$acc->name} before equipping it."], 403);
            }
        }

        DB::transaction(function () use ($pet, $categories, $requestedIds) {
            foreach ($categories as $category) {
                $accessoryId = $requestedIds[$category] ?? null;
                if ($accessoryId) {
                    PetEquippedAccessory::query()->updateOrCreate(
                        ['pet_id' => $pet->id, 'category' => $category],
                        ['accessory_id' => $accessoryId]
                    );
                } else {
                    PetEquippedAccessory::query()
                        ->where('pet_id', $pet->id)
                        ->where('category', $category)
                        ->delete();
                }
            }
        });

        return response()->json([
            'message' => 'Pet outfit saved!',
            'data' => $this->buildPayload($user->fresh()),
        ]);
    }

    private function buildPayload(User $user): array
    {
        $pet = $user->pet()->first();

        $ownedRecords = UserPetAccessory::query()
            ->where('user_id', $user->id)
            ->get()
            ->keyBy('accessory_id');

        $equippedRecords = $pet
            ? PetEquippedAccessory::query()
                ->where('pet_id', $pet->id)
                ->with('accessory')
                ->get()
            : collect();

        $equippedByCategory = [];
        foreach (array_keys(PetAccessory::CATEGORIES) as $cat) {
            $equippedByCategory[$cat] = null;
        }
        foreach ($equippedRecords as $eq) {
            if ($eq->accessory) {
                $equippedByCategory[$eq->category] = $eq->accessory_id;
            }
        }

        $equippedIds = array_filter(array_values($equippedByCategory));

        $accessories = PetAccessory::query()
            ->where('is_active', true)
            ->orderByRaw("CASE category WHEN 'headwear' THEN 1 WHEN 'hair' THEN 2 WHEN 'face' THEN 3 WHEN 'neck' THEN 4 WHEN 'back' THEN 5 WHEN 'effect' THEN 6 ELSE 7 END")
            ->orderBy('price')
            ->get()
            ->map(function (PetAccessory $item) use ($ownedRecords, $equippedIds) {
                $ownership = $ownedRecords->get($item->id);

                return [
                    'id' => $item->id,
                    'name' => $item->name,
                    'description' => $item->description,
                    'category' => $item->category,
                    'image_url' => $item->image_url,
                    'price' => (int) $item->price,
                    'rarity' => $item->rarity,
                    'layer_order' => (int) $item->layer_order,
                    'owned' => $ownership !== null,
                    'equipped' => in_array($item->id, $equippedIds, true),
                    'purchased_at' => $ownership?->purchased_at?->toIso8601String(),
                ];
            })
            ->values();

        $categories = collect(PetAccessory::CATEGORIES)->map(fn (array $meta, string $id) => [
            'id' => $id,
            'label' => $meta['label'],
            'description' => $meta['description'],
            'layer_order' => $meta['layer_order'],
        ])->values();

        return [
            'coins' => (int) $user->coins,
            'categories' => $categories,
            'accessories' => $accessories,
            'equipped' => $equippedByCategory,
            'equipped_items' => $equippedRecords
                ->filter(fn (PetEquippedAccessory $eq) => $eq->accessory !== null)
                ->sortBy(fn (PetEquippedAccessory $eq) => $eq->accessory->layer_order)
                ->map(fn (PetEquippedAccessory $eq) => [
                    'id' => $eq->accessory->id,
                    'name' => $eq->accessory->name,
                    'category' => $eq->category,
                    'image_url' => $eq->accessory->image_url,
                    'rarity' => $eq->accessory->rarity,
                    'layer_order' => (int) $eq->accessory->layer_order,
                ])
                ->values(),
            'pet' => $pet ? $pet->only(['id', 'species', 'name', 'level', 'xp', 'theme']) : null,
        ];
    }
}
