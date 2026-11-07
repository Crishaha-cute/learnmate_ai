<?php

namespace App\Http\Controllers;

use App\Services\ActivityCalendar;
use Illuminate\Http\Request;

class ActivityCalendarController extends Controller
{
    public function index(Request $request, ActivityCalendar $calendar)
    {
        $data = $request->validate(['days' => ['sometimes', 'integer', 'between:1,365'], 'user_id' => ['missing']]);

        return response()->json(['success' => true, 'data' => $calendar->forUser($request->user(), $data['days'] ?? 365)])
            ->header('Cache-Control', 'private, no-store');
    }

    public function timezone(Request $request)
    {
        $data = $request->validate(['timezone' => ['required', 'string', 'timezone:all']]);
        $request->user()->forceFill(['timezone' => $data['timezone']])->save();

        return response()->json(['data' => ['timezone' => $data['timezone']]]);
    }
}
