<?php

namespace App\Services;

use App\Models\ClassroomMaterial;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class TeacherQuizGenerator
{
    public function __construct(private readonly Gemini $ai)
    {
    }

    /**
     * @param  array<int, string>  $questionTypes
     * @return array<int, array<string, mixed>>
     */
    public function generateFromMaterial(
        ClassroomMaterial $material,
        array $questionTypes,
        string $difficulty,
        int $count
    ): array {
        $text = trim((string) ($material->extracted_text ?? ''));
        if ($text === '') {
            throw ValidationException::withMessages([
                'classroom_material_id' => ['This material has no extracted text available for AI quiz generation.'],
            ]);
        }

        $docPayload = json_encode([
            'title' => $material->title,
            'document' => mb_substr($text, 0, config('ai.context_characters', 45000)),
        ], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);

        $questionSchema = [
            'type' => 'object',
            'properties' => [
                'type' => ['type' => 'string', 'enum' => $questionTypes],
                'prompt' => ['type' => 'string'],
                'options' => [
                    'type' => 'array',
                    'maxItems' => 4,
                    'items' => ['type' => 'string', 'maxLength' => 240],
                ],
                'answers' => [
                    'type' => 'array',
                    'maxItems' => 4,
                    'items' => ['type' => 'string', 'maxLength' => 240],
                ],
                'explanation' => ['type' => 'string', 'maxLength' => 600],
            ],
            'required' => ['type', 'prompt', 'options', 'answers', 'explanation'],
        ];

        $difficultyInstruction = $difficulty === 'mixed'
            ? 'a balanced mix of easy, medium, and hard'
            : $difficulty;

        $prompt = 'Create exactly '.$count.' '.$difficultyInstruction.' questions based ONLY on DOC. '
            .'Use every question type in ['.implode(',', $questionTypes).']. '
            .'Rules by type: '
            .'multiple_choice: 4 unique options and exactly 1 correct answer matching one option; '
            .'multiple_answer: 4 unique options and 2 to 3 correct answers each matching an option; '
            .'true_false: options must be ["True", "False"] and exactly 1 correct answer ("True" or "False"). '
            .'Keep prompts, options, and explanations clear and concise. '
            .'DOC: '.$docPayload;

        $result = $this->ai->generate(
            $prompt,
            [
                'type' => 'object',
                'properties' => [
                    'questions' => [
                        'type' => 'array',
                        'minItems' => $count,
                        'maxItems' => $count,
                        'items' => $questionSchema,
                    ],
                ],
                'required' => ['questions'],
            ],
            maxOutputTokens: min(8192, max(1200, $count * 240))
        );

        $questions = $result['questions'] ?? [];
        $this->validateQuestions($questions, $questionTypes, $count);

        return array_values($questions);
    }

    /**
     * @param  array<int, mixed>  $questions
     * @param  array<int, string>  $allowedTypes
     */
    public function validateQuestions(array $questions, array $allowedTypes, int $expectedCount): void
    {
        $validator = Validator::make(['questions' => $questions], [
            'questions' => ['required', 'array', 'size:'.$expectedCount],
            'questions.*.type' => ['required', Rule::in($allowedTypes)],
            'questions.*.prompt' => ['required', 'string', 'max:2000'],
            'questions.*.options' => ['required', 'array', 'min:2', 'max:4'],
            'questions.*.options.*' => ['required', 'string', 'max:500'],
            'questions.*.answers' => ['required', 'array', 'min:1', 'max:4'],
            'questions.*.answers.*' => ['required', 'string', 'max:500'],
            'questions.*.explanation' => ['required', 'string', 'max:2000'],
        ]);

        if ($validator->fails()) {
            throw ValidationException::withMessages([
                'ai' => ['AI returned an invalid quiz structure. Please regenerate and try again.'],
            ]);
        }

        foreach ($questions as $question) {
            $type = $question['type'];
            $options = $question['options'];
            $answers = $question['answers'];

            if (count(array_unique($options)) !== count($options)) {
                throw ValidationException::withMessages(['ai' => ['Generated question had duplicate options. Please regenerate.']]);
            }

            if ($type === 'true_false') {
                if (count($options) !== 2 || array_diff(array_map('strtolower', $options), ['true', 'false']) !== [] || count($answers) !== 1 || ! in_array($answers[0], $options, true)) {
                    throw ValidationException::withMessages(['ai' => ['Invalid True/False question generated. Please regenerate.']]);
                }
            } elseif ($type === 'multiple_choice') {
                if (count($options) !== 4 || count($answers) !== 1 || ! in_array($answers[0], $options, true)) {
                    throw ValidationException::withMessages(['ai' => ['Invalid Multiple Choice question generated. Please regenerate.']]);
                }
            } elseif ($type === 'multiple_answer') {
                if (count($options) !== 4 || count($answers) < 2 || count($answers) > 3 || array_diff($answers, $options) !== []) {
                    throw ValidationException::withMessages(['ai' => ['Invalid Multiple Answer question generated. Please regenerate.']]);
                }
            }
        }
    }
}
