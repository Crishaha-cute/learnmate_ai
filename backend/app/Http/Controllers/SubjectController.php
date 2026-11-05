<?php

namespace App\Http\Controllers;

use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class SubjectController extends Controller
{
    public function index(Request $request)
    {
        return response()->json(['data' => $request->user()->subjects()->orderBy('name')->get(['id', 'name'])]);
    }

    private function data(Request $request): array
    {
        $data = $request->validate(['name' => ['required', 'string', 'max:100'], 'user_id' => ['missing'], 'id' => ['missing'], 'name_key' => ['missing']]);

        return ['name' => $data['name'], 'name_key' => mb_strtolower($data['name'], 'UTF-8')];
    }

    public function store(Request $request)
    {
        try {
            $subject = $request->user()->subjects()->create($this->data($request));
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['name' => 'You already have a subject with this name.']);
        }

        return response()->json(['data' => $subject->only(['id', 'name'])], 201);
    }

    public function update(Request $request, string $subject)
    {
        $record = $request->user()->subjects()->findOrFail($subject);
        try {
            $record->update($this->data($request));
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['name' => 'You already have a subject with this name.']);
        }

        return response()->json(['data' => $record->only(['id', 'name'])]);
    }

    public function destroy(Request $request, string $subject)
    {
        $request->user()->subjects()->findOrFail($subject)->delete();

        return response()->noContent();
    }
}
