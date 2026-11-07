<?php

return [
    // A fixed reward window prevents changing the study timezone to reset claims or XP caps.
    'timezone' => 'Asia/Manila',
    'daily_xp_limit' => 150,
    'xp' => ['flashcard_review' => 5, 'study_session' => 10, 'quiz' => 20],
    'tasks' => [
        'add-material' => ['title' => 'Upload a document', 'coins' => 10, 'target' => 1, 'to' => '/documents?upload=1'],
        'create-card' => ['title' => 'Create a flashcard', 'coins' => 10, 'target' => 1, 'to' => '/flashcards'],
        'review-cards' => ['title' => 'Review 3 cards', 'coins' => 20, 'target' => 3, 'to' => '/flashcards'],
        'complete-quiz' => ['title' => 'Complete a quiz', 'coins' => 20, 'target' => 1, 'to' => '/quizzes'],
    ],
    'cosmetics' => [
        'lavender' => ['name' => 'Lavender', 'type' => 'theme', 'cost' => 0],
        'rose' => ['name' => 'Rose', 'type' => 'theme', 'cost' => 20],
        'sky' => ['name' => 'Sky', 'type' => 'theme', 'cost' => 20],
        'ribbon' => ['name' => 'Ribbon', 'type' => 'accessory', 'cost' => 40],
        'sparkles' => ['name' => 'Sparkles', 'type' => 'accessory', 'cost' => 60],
    ],
];
