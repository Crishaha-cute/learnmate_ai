<?php

return [
    'timezone' => 'Asia/Manila',
    // Minimum counts for intensity levels 0, 1, 2, 3, and 4.
    'intensity_thresholds' => [0, 1, 2, 4, 7],
    'study_session_seconds' => 30,
    'daily_card_reviews' => 3,
    // The existing fixed practice quiz. Answers are graded only by Laravel.
    'practice_quiz' => [
        'id' => 'recall-v1',
        'title' => 'Recall practice',
        'question' => 'Which activity uses recall?',
        'options' => ['Rereading', 'Answering from memory', 'Highlighting'],
        'answer' => 1,
        'explanation' => 'Answering from memory practices recall.',
    ],
];
