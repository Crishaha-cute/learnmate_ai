<?php

namespace App\Http\Controllers;

use App\Models\Pet;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PetController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        return $this->respond($request->user()->pet()->first());
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'species' => ['required', 'string', Rule::in(Pet::SPECIES)],
            'name' => ['required', 'string', 'min:1', 'max:20'],
            ...$this->serverOwnedFields(),
        ]);

        if ($request->user()->pet()->exists()) {
            return $this->alreadyExists();
        }

        $pet = new Pet(['species' => $data['species'], 'name' => $data['name']]);
        $pet->level = 1;
        $pet->xp = 0;

        try {
            // The relation assigns the owner; the unique index handles concurrent requests.
            $request->user()->pet()->save($pet);
        } catch (UniqueConstraintViolationException) {
            return $this->alreadyExists();
        }

        return $this->respond($pet->refresh(), 201);
    }

    public function update(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'min:1', 'max:20'],
            'species' => ['missing'],
            ...$this->serverOwnedFields(),
        ]);
        $pet = $request->user()->pet()->first();
        if (! $pet) {
            return response()->json(['message' => 'Choose and name a companion first.', 'pet' => null], 404);
        }
        $pet->update(['name' => $data['name']]);

        return $this->respond($pet->refresh());
    }

    private function serverOwnedFields(): array
    {
        return [
            'id' => ['missing'],
            'user_id' => ['missing'],
            'level' => ['missing'],
            'xp' => ['missing'],
            'theme' => ['missing'],
            'accessory' => ['missing'],
            'created_at' => ['missing'],
            'updated_at' => ['missing'],
        ];
    }

    private function respond(?Pet $pet, int $status = 200): JsonResponse
    {
        return response()->json(['pet' => $pet?->only(['id', 'species', 'name', 'level', 'xp', 'theme', 'accessory', 'created_at', 'updated_at'])], $status);
    }

    private function alreadyExists(): JsonResponse
    {
        return response()->json(['message' => 'You already have a companion. You can rename your existing pet.'], 409);
    }
}
