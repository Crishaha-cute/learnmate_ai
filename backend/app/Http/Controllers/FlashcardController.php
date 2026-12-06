<?php

namespace App\Http\Controllers;

use App\Models\Flashcard;
use App\Services\LearningActivityRecorder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class FlashcardController extends Controller
{
    public function index(Request $request)
    {
        return response()->json(['data' => $request->user()->flashcards()->orderBy('id')->get()->map(fn (Flashcard $card) => $card->apiData())]);
    }

    public function store(Request $request, LearningActivityRecorder $recorder)
    {
        $data = $request->validate([
            'id' => ['required', 'uuid'],
            'deck_id' => ['nullable', 'string', 'max:64'],
            'deck_title' => ['nullable', 'string', 'max:200'],
            'front' => ['required', 'string', 'max:2000'],
            'back' => ['required', 'string', 'max:5000'],
            'user_id' => ['missing'],
            'created_at' => ['missing'],
        ]);
        $card = DB::transaction(function () use ($request, $data, $recorder) {
            $request->user()->newQuery()->whereKey($request->user()->id)->lockForUpdate()->firstOrFail();
            $card = $request->user()->flashcards()->firstOrCreate(
                ['client_id' => $data['id']],
                [
                    'deck_id' => $data['deck_id'] ?? null,
                    'deck_title' => $data['deck_title'] ?? null,
                    'front' => $data['front'],
                    'back' => $data['back'],
                ]
            );
            if ($card->wasRecentlyCreated) {
                $recorder->dailyTask($request->user(), 'create-card');
            }

            return $card;
        });

        return response()->json(['data' => $card->apiData(), 'created' => $card->wasRecentlyCreated], $card->wasRecentlyCreated ? 201 : 200);
    }

    public function update(Request $request, string $card)
    {
        $record = $request->user()->flashcards()->where('client_id', $card)->firstOrFail();
        $data = $request->validate(['front' => ['required', 'string', 'max:2000'], 'back' => ['required', 'string', 'max:5000'], 'user_id' => ['missing'], 'id' => ['missing']]);
        $record->update($data);

        return response()->json(['data' => $record->apiData()]);
    }

    public function destroy(Request $request, string $card)
    {
        $request->user()->flashcards()->where('client_id', $card)->firstOrFail()->delete();

        return response()->noContent();
    }
}
