<?php

namespace Tests\Feature;

use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;
use Tests\TestCase;

class MissingFeaturesTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        if (config('database.default') !== 'sqlite' || config('database.connections.sqlite.database') !== ':memory:') throw new \LogicException('Feature tests require isolated SQLite.');
        $this->artisan('migrate', ['--no-interaction' => true])->assertExitCode(0);
        config(['ai.gemini_key' => 'test-only-key', 'ai.gemini_chatbot_key' => 'test-chatbot-key', 'ai.gemini_model' => 'gemini-3.8-flash']);
        Http::preventStrayRequests();
        Notification::fake();
        CarbonImmutable::setTestNow(CarbonImmutable::parse('2026-11-07 04:00:00', 'UTC'));
    }

    protected function tearDown(): void
    {
        CarbonImmutable::setTestNow(); parent::tearDown();
    }

    private function login(): User
    {
        $user = User::factory()->create();
        $user->pet()->create(['species' => 'dragon', 'name' => 'Atlas']);
        $this->actingAs($user, 'sanctum'); return $user;
    }

    private function material(User $user)
    {
        return $user->studyMaterials()->create(['title' => 'Networks', 'type' => 'note', 'content' => 'HTTP exchanges requests and responses. DNS resolves names. TLS encrypts traffic.', 'extraction_status' => 'complete']);
    }

    private function fakeAi(array $value): void
    {
        Http::fake(['generativelanguage.googleapis.com/*' => Http::response(['candidates' => [['finishReason' => 'STOP', 'content' => ['parts' => [['text' => json_encode($value)]]]]]])]);
    }

    private function questions(): array
    {
        return [
            ['type' => 'multiple_choice', 'prompt' => 'What does HTTP exchange?', 'options' => ['Requests', 'Names', 'Images', 'Keys'], 'answers' => ['Requests'], 'explanation' => 'HTTP exchanges requests and responses.'],
            ['type' => 'true_false', 'prompt' => 'DNS resolves names.', 'options' => ['True', 'False'], 'answers' => ['True'], 'explanation' => 'DNS resolves domain names.'],
            ['type' => 'identification', 'prompt' => 'Name the encrypted transport protocol.', 'options' => [], 'answers' => ['TLS'], 'explanation' => 'TLS encrypts transport.'],
            ['type' => 'enumeration', 'prompt' => 'List the protocols mentioned.', 'options' => [], 'answers' => ['HTTP', 'DNS', 'TLS'], 'explanation' => 'All three appear in the document.'],
        ];
    }

    private function quiz(User $user): string
    {
        $this->fakeAi(['questions' => $this->questions()]);
        return $this->postJson('/api/ai/quizzes', ['material_id' => $this->material($user)->id, 'formats' => ['multiple_choice', 'true_false', 'identification', 'enumeration'], 'difficulty' => 'medium', 'count' => 4])->assertCreated()->json('data.session_id');
    }

    public function test_new_private_endpoints_require_authentication(): void
    {
        foreach (['/api/ai/quizzes', '/api/ai/flashcards', '/api/ai/assistant', '/api/ai/explain', '/api/study-materials/1/ocr', '/api/rewards/claim', '/api/pet/cosmetics', '/api/generated-quiz-sessions/id/complete'] as $path) $this->postJson($path)->assertUnauthorized();
        $this->getJson('/api/rewards')->assertUnauthorized();
        $this->getJson('/api/generated-quiz-sessions/id')->assertUnauthorized();
    }

    public function test_missing_key_produces_clear_error_and_no_requests_or_fake_records(): void
    {
        $user = $this->login(); $material = $this->material($user);
        config(['ai.gemini_key' => 'your_gemini_api_key_here']);
        $this->postJson('/api/ai/flashcards', ['material_id' => $material->id, 'count' => 2])->assertUnprocessable()->assertJsonValidationErrors('ai');
        Http::assertNothingSent(); $this->assertDatabaseCount('flashcards', 0); $this->assertDatabaseCount('generated_quizzes', 0);
    }

    public function test_gemini_header_json_schema_and_owned_context_are_used(): void
    {
        $user = $this->login(); $material = $this->material($user); $this->fakeAi(['answer' => 'HTTP transfers requests and responses.']);
        $this->postJson('/api/ai/assistant', ['question' => 'Explain HTTP', 'material_id' => $material->id])->assertOk()->assertJsonPath('data.sources.0.id', $material->id);
        Http::assertSent(fn ($request) => $request->hasHeader('x-goog-api-key', 'test-chatbot-key') && isset($request['generationConfig']['responseJsonSchema']) && str_contains($request['contents'][0]['parts'][0]['text'], 'HTTP exchanges'));
    }

    public function test_chatbot_uses_separate_gemini_api_key_from_learning_endpoints(): void
    {
        $user = $this->login();
        $material = $this->material($user);

        $wrap = fn (array $value) => ['candidates' => [['finishReason' => 'STOP', 'content' => ['parts' => [['text' => json_encode($value)]]]]]];
        Http::fake(['generativelanguage.googleapis.com/*' => Http::sequence()
            ->push($wrap(['answer' => 'Chatbot answer']))
            ->push($wrap(['answer' => 'Explain answer']))
            ->push($wrap(['cards' => [['front' => 'HTTP?', 'back' => 'Requests and responses']]]))
            ->push($wrap(['questions' => $this->questions()]))
            ->push($wrap(['answer' => 'Still works'])),
        ]);

        $this->postJson('/api/ai/assistant', ['question' => 'Explain HTTP', 'material_id' => $material->id])->assertOk();
        $this->postJson('/api/ai/explain', ['question' => 'Explain HTTP', 'material_id' => $material->id])->assertOk();
        $this->postJson('/api/ai/flashcards', ['material_id' => $material->id, 'count' => 1])->assertCreated();
        $this->postJson('/api/ai/quizzes', ['material_id' => $material->id, 'formats' => ['multiple_choice', 'true_false', 'identification', 'enumeration'], 'difficulty' => 'medium', 'count' => 4])->assertCreated();

        $recorded = Http::recorded();
        $this->assertCount(4, $recorded);
        $this->assertTrue($recorded[0][0]->hasHeader('x-goog-api-key', 'test-chatbot-key'));
        $this->assertTrue($recorded[1][0]->hasHeader('x-goog-api-key', 'test-only-key'));
        $this->assertTrue($recorded[2][0]->hasHeader('x-goog-api-key', 'test-only-key'));
        $this->assertTrue($recorded[3][0]->hasHeader('x-goog-api-key', 'test-only-key'));

        config(['ai.gemini_chatbot_key' => 'your_gemini_chatbot_api_key_here']);
        $this->postJson('/api/ai/assistant', ['question' => 'Explain HTTP', 'material_id' => $material->id])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('ai');
        $this->postJson('/api/ai/explain', ['question' => 'Explain HTTP', 'material_id' => $material->id])->assertOk();
    }

    public function test_gemini_retries_a_transient_provider_failure(): void
    {
        $user = $this->login(); $material = $this->material($user);
        $success = ['candidates' => [[
            'finishReason' => 'STOP',
            'content' => ['parts' => [['text' => json_encode(['answer' => 'HTTP transfers requests and responses.'])]]],
        ]]];
        Http::fake(['generativelanguage.googleapis.com/*' => Http::sequence()
            ->push([], 503)
            ->push($success)]);

        $this->postJson('/api/ai/assistant', ['question' => 'Explain HTTP', 'material_id' => $material->id])
            ->assertOk()
            ->assertJsonPath('data.answer', 'HTTP transfers requests and responses.');

        Http::assertSentCount(2);
    }

    public function test_gemini_reports_a_clear_message_after_repeated_service_failures(): void
    {
        $user = $this->login(); $material = $this->material($user);
        Http::fake(['generativelanguage.googleapis.com/*' => Http::sequence()->push([], 503)->push([], 503)->push([], 503)]);

        $this->postJson('/api/ai/assistant', ['question' => 'Explain HTTP', 'material_id' => $material->id])
            ->assertUnprocessable()
            ->assertJsonPath('errors.ai.0', 'The AI service is temporarily unavailable. Please retry shortly.');

        Http::assertSentCount(3);
    }

    public function test_provider_errors_and_invalid_generated_data_do_not_leak_or_save(): void
    {
        $user = $this->login(); $material = $this->material($user);
        Http::fake(['*' => Http::response(['error' => 'private-key-or-document'], 401)]);
        $this->postJson('/api/ai/assistant', ['question' => 'Explain HTTP'])->assertUnprocessable()->assertDontSee('private-key-or-document');
        $this->fakeAi(['cards' => [['front' => '', 'back' => 'invalid']]]);
        $this->postJson('/api/ai/flashcards', ['material_id' => $material->id, 'count' => 1])->assertUnprocessable();
        $this->assertDatabaseCount('flashcards', 0);
    }

    public function test_gemini_logs_safe_diagnostics_without_sensitive_data(): void
    {
        $user = $this->login();
        $material = $this->material($user);
        Log::spy();

        $longProviderMessage = "User location is not supported for key test-chatbot-key.\n".str_repeat('x', 300);
        Http::fake(['generativelanguage.googleapis.com/*' => Http::response([
            'error' => ['code' => 400, 'status' => 'FAILED_PRECONDITION', 'message' => $longProviderMessage],
        ], 400)]);

        $this->postJson('/api/ai/assistant', ['question' => 'Explain HTTP secret question', 'material_id' => $material->id])
            ->assertUnprocessable()
            ->assertJsonPath('errors.ai.0', 'AI could not complete this request. Check the server key, model access, or quota and retry.');

        Log::shouldHaveReceived('warning')->withArgs(function (string $message, array $context): bool {
            $encoded = json_encode($context);
            if ($encoded === false || str_contains($encoded, 'test-chatbot-key') || str_contains($encoded, 'Explain HTTP secret question') || str_contains($encoded, 'HTTP exchanges')) {
                return false;
            }

            if ($message === 'Gemini API returned an error response.') {
                $providerMsg = $context['provider_error_message'] ?? '';

                return ($context['http_status'] ?? null) === 400
                    && ($context['error_status'] ?? null) === 'FAILED_PRECONDITION'
                    && is_string($providerMsg)
                    && str_contains($providerMsg, '[REDACTED]')
                    && ! str_contains($providerMsg, "\n")
                    && mb_strlen($providerMsg, 'UTF-8') <= 243;
            }

            return $message === 'Gemini request could not be completed.'
                && ($context['exception_class'] ?? null) === \RuntimeException::class;
        })->twice();
    }

    public function test_flashcard_generation_persists_valid_cards_without_awarding_review_xp(): void
    {
        $user = $this->login(); $material = $this->material($user);
        $this->fakeAi(['cards' => [['front' => 'HTTP?', 'back' => 'Requests and responses'], ['front' => 'DNS?', 'back' => 'Name resolution']]]);
        $this->postJson('/api/ai/flashcards', ['material_id' => $material->id, 'count' => 2])->assertCreated()->assertJsonCount(2, 'data');
        $this->getJson('/api/flashcards')->assertJsonCount(2, 'data');
        $this->assertSame(0, $user->fresh()->pet->xp);
        $this->getJson('/api/rewards')->assertJsonPath('data.tasks.1.completed', true);
    }

    public function test_quiz_supports_mixed_formats_saved_answers_and_server_grading(): void
    {
        $user = $this->login(); $id = $this->quiz($user);
        Http::assertSent(fn ($request) => $request['generationConfig']['maxOutputTokens'] === 2048 && str_contains($request['contents'][0]['parts'][0]['text'], 'DOC:'));
        $this->getJson('/api/generated-quiz-sessions/'.$id)->assertOk()->assertJsonMissingPath('data.questions.0.answers')->assertJsonMissingPath('data.questions.0.explanation');
        $this->postJson('/api/generated-quiz-sessions/'.$id.'/complete')->assertUnprocessable();
        foreach (['Requests', 'True', 'tls', 'DNS, TLS, HTTP'] as $index => $answer) $this->patchJson('/api/generated-quiz-sessions/'.$id, ['position' => $index, 'answer' => $answer])->assertOk();
        $this->getJson('/api/generated-quiz-sessions/'.$id)->assertJsonPath('data.answers.2', 'tls')->assertJsonPath('data.position', 3);
        $this->getJson('/api/learning-sessions/continue')->assertJsonPath('data.0.total', 4)->assertJsonPath('data.0.resume_url', '/quiz/'.$id);
        $this->postJson('/api/generated-quiz-sessions/'.$id.'/complete', ['score' => 999])->assertUnprocessable();
        $this->postJson('/api/generated-quiz-sessions/'.$id.'/complete')->assertOk()->assertJsonPath('data.result.score', 4)->assertJsonPath('data.result.total', 4);
        $this->postJson('/api/generated-quiz-sessions/'.$id.'/complete')->assertOk();
        $this->assertSame(20, $user->fresh()->pet->xp);
        $this->getJson('/api/progress/activity-calendar?days=1')->assertJsonPath('data.days.0.quizzes', 1);
        $this->getJson('/api/learning-sessions/continue')->assertJsonCount(0, 'data');
    }

    public function test_quiz_invalid_options_or_missing_formats_do_not_create_records(): void
    {
        $user = $this->login(); $material = $this->material($user);
        $bad = $this->questions()[0]; $bad['answers'] = ['Not an option']; $this->fakeAi(['questions' => [$bad]]);
        $this->postJson('/api/ai/quizzes', ['material_id' => $material->id, 'formats' => ['multiple_choice'], 'difficulty' => 'easy', 'count' => 1])->assertUnprocessable();
        $this->assertDatabaseCount('generated_quizzes', 0);
    }

    public function test_cross_account_documents_quizzes_and_ocr_are_protected(): void
    {
        $owner = $this->login(); $id = $this->quiz($owner); $material = $this->material($owner);
        $this->login();
        $this->postJson('/api/ai/assistant', ['question' => 'Read this document', 'material_id' => $material->id])->assertNotFound();
        $this->postJson('/api/ai/flashcards', ['material_id' => $material->id, 'count' => 2])->assertNotFound();
        $this->postJson('/api/study-materials/'.$material->id.'/ocr')->assertNotFound();
        $this->getJson('/api/generated-quiz-sessions/'.$id)->assertNotFound();
        $this->patchJson('/api/generated-quiz-sessions/'.$id, ['position' => 0, 'answer' => 'stolen'])->assertNotFound();
        $this->postJson('/api/generated-quiz-sessions/'.$id.'/complete')->assertNotFound();
    }

    public function test_ocr_uses_private_pdf_and_preserves_original(): void
    {
        Storage::fake('materials'); $user = $this->login();
        Storage::disk('materials')->put('scan.pdf', '%PDF-test-original');
        $material = $user->studyMaterials()->create(['title' => 'Scan', 'type' => 'pdf', 'file_path' => 'scan.pdf', 'extraction_status' => 'no_text']);
        $this->fakeAi(['text' => 'Recognized scan text']);
        $this->postJson('/api/study-materials/'.$material->id.'/ocr')->assertOk()->assertJsonPath('data.content', 'Recognized scan text')->assertJsonMissingPath('data.file_path');
        Http::assertSent(fn ($request) => $request['contents'][0]['parts'][1]['inlineData']['mimeType'] === 'application/pdf');
        $this->assertSame('%PDF-test-original', Storage::disk('materials')->get('scan.pdf'));
    }

    public function test_reward_claims_are_verified_and_idempotent_and_cosmetics_persist(): void
    {
        $user = $this->login();
        $this->postJson('/api/rewards/claim', ['task' => 'create-card'])->assertUnprocessable();
        $this->postJson('/api/flashcards', ['id' => (string) Str::uuid(), 'front' => 'A?', 'back' => 'B'])->assertCreated();
        $this->postJson('/api/rewards/claim', ['task' => 'create-card', 'coins' => 1000])->assertUnprocessable();
        $this->postJson('/api/rewards/claim', ['task' => 'create-card'])->assertOk()->assertJsonPath('data.coins', 10);
        $this->postJson('/api/rewards/claim', ['task' => 'create-card'])->assertOk()->assertJsonPath('data.coins', 10);
        $this->postJson('/api/pet/cosmetics', ['item' => 'ribbon'])->assertUnprocessable();
        $quiz = $this->postJson('/api/practice-quiz/start')->json('data.id');
        $this->postJson('/api/practice-quiz/'.$quiz.'/complete', ['answer' => 1])->assertOk();
        $this->postJson('/api/rewards/claim', ['task' => 'complete-quiz'])->assertOk()->assertJsonPath('data.coins', 30);
        $this->postJson('/api/pet/cosmetics', ['item' => 'sky'])->assertOk()->assertJsonPath('data.coins', 10);
        $this->postJson('/api/pet/cosmetics', ['item' => 'sky'])->assertOk()->assertJsonPath('data.coins', 10);
        $this->getJson('/api/pet')->assertJsonPath('pet.theme', 'sky')->assertJsonPath('pet.xp', 20);
        $this->assertSame(1, DB::table('pet_cosmetics')->where('user_id', $user->id)->count());
        $this->assertSame(2, DB::table('reward_claims')->where('user_id', $user->id)->count());
    }

    public function test_daily_xp_limit_is_enforced_on_real_completed_quizzes(): void
    {
        $user = $this->login();
        for ($i = 0; $i < 8; $i++) {
            CarbonImmutable::setTestNow(CarbonImmutable::now('UTC')->addMinutes(2));
            $id = $this->quiz($user);
            foreach (['Requests', 'True', 'TLS', 'HTTP, DNS, TLS'] as $index => $answer) $this->patchJson('/api/generated-quiz-sessions/'.$id, ['position' => $index, 'answer' => $answer])->assertOk();
            $this->postJson('/api/generated-quiz-sessions/'.$id.'/complete')->assertOk();
        }
        $this->assertSame(150, (int) $user->learningActivities()->sum('reward_xp'));
        $this->getJson('/api/pet')->assertJsonPath('pet.level', 2)->assertJsonPath('pet.xp', 50);
    }

    public function test_password_recovery_is_generic_and_token_is_single_use(): void
    {
        $user = User::factory()->create(['password' => 'OldPassword123']);
        $known = $this->postJson('/forgot-password', ['email' => $user->email])->assertOk()->json();
        $unknown = $this->postJson('/forgot-password', ['email' => 'missing@example.test'])->assertOk()->json();
        $this->assertSame($known, $unknown);
        $token = null;
        Notification::assertSentTo($user, ResetPassword::class, function ($notice) use (&$token, $user) {
            $token = $notice->token; $this->assertStringContainsString('/reset-password?', $notice->toMail($user)->actionUrl); return true;
        });
        $data = ['email' => $user->email, 'token' => $token, 'password' => 'NewPassword123', 'password_confirmation' => 'NewPassword123'];
        $this->postJson('/reset-password', $data)->assertOk();
        $this->assertTrue(Hash::check('NewPassword123', $user->fresh()->password));
        $this->postJson('/reset-password', $data)->assertUnprocessable();
        $this->assertDatabaseCount('password_reset_tokens', 0);
    }

    public function test_verification_email_uses_signed_link_and_rejects_other_accounts_and_tampering(): void
    {
        $user = User::factory()->unverified()->create(); $this->actingAs($user, 'sanctum');
        $this->postJson('/api/email/verification-notification')->assertOk();
        Notification::assertSentTo($user, VerifyEmail::class, function ($notice) use ($user) {
            $url = $notice->toMail($user)->actionUrl; $this->assertStringContainsString('/verify-email?link=', $url); return true;
        });
        $link = URL::temporarySignedRoute('verification.verify', now()->addMinutes(60), ['id' => $user->id, 'hash' => sha1($user->email)], absolute: false);
        $this->getJson($link.'&tamper=1')->assertForbidden();
        $this->getJson($link)->assertOk();
        $this->assertNotNull($user->fresh()->email_verified_at);
        $other = User::factory()->create(); $this->actingAs($other, 'sanctum');
        $this->getJson($link)->assertForbidden();
    }

    public function test_quiz_history_is_private_and_preserves_finished_results(): void
    {
        $user = $this->login(); $id = $this->quiz($user);
        $this->getJson('/api/generated-quiz-sessions')->assertOk()->assertJsonPath('data.0.id', $id)->assertJsonMissingPath('data.0.questions');
        $this->login();
        $this->getJson('/api/generated-quiz-sessions')->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_empty_ocr_response_preserves_existing_document_text(): void
    {
        Storage::fake('materials'); $user = $this->login(); Storage::disk('materials')->put('scan.pdf', '%PDF-original');
        $material = $user->studyMaterials()->create(['title' => 'Scan', 'type' => 'pdf', 'file_path' => 'scan.pdf', 'content' => 'Existing text', 'extraction_status' => 'complete']);
        $this->fakeAi(['text' => '']);
        $this->postJson('/api/study-materials/'.$material->id.'/ocr')->assertUnprocessable();
        $this->assertSame('Existing text', $material->fresh()->content);
    }

    public function test_password_reset_invalidates_saved_database_sessions(): void
    {
        $user = User::factory()->create(); $token = app('auth.password.broker')->createToken($user);
        DB::table('sessions')->insert(['id' => Str::random(40), 'user_id' => $user->id, 'payload' => base64_encode('test-only'), 'last_activity' => time()]);
        $this->postJson('/reset-password', ['email' => $user->email, 'token' => $token, 'password' => 'UpdatedPassword123', 'password_confirmation' => 'UpdatedPassword123'])->assertOk();
        $this->assertSame(0, DB::table('sessions')->where('user_id', $user->id)->count());
        Auth::forgetGuards(); $this->getJson('/api/user')->assertUnauthorized();
    }

    public function test_changing_study_timezone_cannot_reset_reward_claims(): void
    {
        $this->login(); $quiz = $this->postJson('/api/practice-quiz/start')->json('data.id');
        $this->postJson('/api/practice-quiz/'.$quiz.'/complete', ['answer' => 1])->assertOk();
        $this->postJson('/api/rewards/claim', ['task' => 'complete-quiz'])->assertOk()->assertJsonPath('data.coins', 20);
        $this->patchJson('/api/progress/timezone', ['timezone' => 'Pacific/Honolulu'])->assertOk();
        $this->postJson('/api/rewards/claim', ['task' => 'complete-quiz'])->assertOk()->assertJsonPath('data.coins', 20);
        $this->assertDatabaseCount('reward_claims', 1);
    }
}
