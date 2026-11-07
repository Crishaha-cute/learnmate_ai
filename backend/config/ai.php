<?php

return [
    'gemini_key' => env('GEMINI_API_KEY', ''),
    'gemini_model' => env('GEMINI_MODEL', 'gemini-3.8-flash'),
    'timeout' => 90,
    'context_characters' => 40000,
];
