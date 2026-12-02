<?php

return [
    'gemini_key' => env('GEMINI_API_KEY', ''),
    'gemini_chatbot_key' => env('GEMINI_CHATBOT_API_KEY', ''),
    'gemini_model' => env('GEMINI_MODEL', 'gemini-3.8-flash'),
    'timeout' => 90,
    // Keep document-backed generation affordable while retaining enough lesson context.
    'context_characters' => (int) env('AI_CONTEXT_CHARACTERS', 12000),
];
