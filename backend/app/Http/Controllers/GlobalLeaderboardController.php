<?php

namespace App\Http\Controllers;

use App\Services\GlobalLeaderboardService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class GlobalLeaderboardController extends Controller
{
    public function index(Request $request, GlobalLeaderboardService $service): JsonResponse
    {
        $data = $request->validate([
            'period' => ['nullable', Rule::in(GlobalLeaderboardService::PERIODS)],
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'between:1,50'],
        ]);

        $payload = $service->getLeaderboard(
            $request->user(),
            $data['period'] ?? 'all_time',
            (int) ($data['page'] ?? 1),
            (int) ($data['per_page'] ?? 20)
        );

        return response()->json($payload);
    }

    public function me(Request $request, GlobalLeaderboardService $service): JsonResponse
    {
        $data = $request->validate([
            'period' => ['nullable', Rule::in(GlobalLeaderboardService::PERIODS)],
        ]);

        return response()->json(
            $service->getMyRanking($request->user(), $data['period'] ?? 'all_time')
        );
    }
}
