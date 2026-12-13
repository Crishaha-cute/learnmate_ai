<?php

return [
    'rp_name' => env('WEBAUTHN_RP_NAME', config('app.name', 'LearnMate AI')),
    'rp_id' => env('WEBAUTHN_RP_ID'),
    'challenge_ttl_seconds' => (int) env('WEBAUTHN_CHALLENGE_TTL', 300),
];
