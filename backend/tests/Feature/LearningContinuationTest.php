<?php

namespace Tests\Feature;

use App\Models\LearningSession;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Str;
use Tests\TestCase;

class LearningContinuationTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        if (config('database.default') !== 'sqlite' || config('database.connections.sqlite.database') !== ':memory:') {
            throw new \LogicException('Continuation tests require isolated in-memory SQLite.');
        }
        $this->artisan('migrate', ['--no-interaction' => true])->assertExitCode(0);
        CarbonImmutable::setTestNow(CarbonImmutable::parse('2026-11-07 04:00:00', 'UTC'));
    }

    protected function tearDown(): void
    {
        CarbonImmutable::setTestNow();
        parent::tearDown();
    }

    private function login(): User
    {
        $user = User::factory()->create();
        $this->actingAs($user, 'sanctum');
        return $user;
    }

    private function card(string $front = 'HTTP requests'): string
    {
        $id = (string) Str::uuid();
        $this->postJson('/api/flashcards', ['id' => $id, 'front' => $front, 'back' => 'Request and response'])->assertCreated();
        return $id;
    }

    private function startCards(): string
    {
        return $this->postJson('/api/learning-sessions/flashcards')->assertOk()->json('data.id');
    }

    private function action(string $session, string $card, string $action)
    {
        return $this->patchJson('/api/learning-sessions/'.$session, ['action' => $action, 'card_id' => $card]);
    }

    public function test_all_continuation_endpoints_require_authentication(): void
    {
        $this->getJson('/api/learning-sessions/continue')->assertUnauthorized();
        $this->getJson('/api/learning-sessions/example')->assertUnauthorized();
        $this->postJson('/api/learning-sessions/flashcards')->assertUnauthorized();
        $this->patchJson('/api/learning-sessions/example', ['action' => 'answer', 'answer' => 1])->assertUnauthorized();
    }

    public function test_empty_list_does_not_create_sessions_or_activity(): void
    {
        $this->login();
        $this->getJson('/api/learning-sessions/continue')->assertOk()->assertJsonCount(0, 'data')->assertJsonPath('meta.total', 0);
        $this->postJson('/api/learning-sessions/flashcards')->assertUnprocessable();
        $this->assertDatabaseCount('learning_sessions', 0);
        $this->assertDatabaseCount('learning_activities', 0);
    }

    public function test_quiz_answer_survives_reload_and_can_finish_on_a_later_day(): void
    {
        $user = $this->login();
        $quiz = $this->postJson('/api/practice-quiz/start')->assertOk()->json('data.id');
        $this->patchJson('/api/learning-sessions/'.$quiz, ['action' => 'answer', 'answer' => 1])->assertOk()->assertJsonPath('data.answer', 1);
        $this->getJson('/api/learning-sessions/'.$quiz)->assertOk()->assertJsonPath('data.answer', 1)->assertJsonPath('data.completed', 0)->assertJsonMissingPath('data.result.correct');
        $this->getJson('/api/learning-sessions/continue')->assertJsonPath('data.0.id', $quiz)->assertJsonPath('data.0.type', 'quiz');
        $this->assertDatabaseCount('learning_activities', 0);
        CarbonImmutable::setTestNow(CarbonImmutable::now('UTC')->addDay());
        $this->postJson('/api/practice-quiz/start')->assertJsonPath('data.id', $quiz);
        $this->postJson('/api/practice-quiz/'.$quiz.'/complete', ['answer' => 1])->assertOk()->assertJsonPath('data.result.correct', true);
        $this->postJson('/api/practice-quiz/'.$quiz.'/complete', ['answer' => 0])->assertOk()->assertJsonPath('data.result.answer', 1);
        $this->postJson('/api/practice-quiz/start')->assertJsonPath('data.id', $quiz);
        $this->getJson('/api/learning-sessions/continue')->assertJsonCount(0, 'data');
        $this->assertSame(1, $user->learningActivities()->where('activity_type', 'quiz')->count());
        $this->getJson('/api/progress/activity-calendar?days=2')->assertJsonPath('data.days.0.quizzes', 0)->assertJsonPath('data.days.1.quizzes', 1);
    }

    public function test_deck_saves_position_reveal_and_review_progress_without_duplicate_completions(): void
    {
        $user = $this->login();
        $first = $this->card();
        $second = $this->card('DNS lookup');
        $id = $this->startCards();
        $this->assertSame($id, $this->startCards());
        $this->action($id, $first, 'review')->assertUnprocessable();
        $this->action($id, $first, 'reveal')->assertOk()->assertJsonPath('data.revealed', true);
        $this->getJson('/api/learning-sessions/'.$id)->assertJsonPath('data.card.id', $first)->assertJsonPath('data.revealed', true);
        $this->action($id, $first, 'review')->assertOk()->assertJsonPath('data.completed', 1)->assertJsonPath('data.total', 2)->assertJsonPath('data.progress_percent', 50)->assertJsonPath('data.card.id', $second);
        $this->action($id, $first, 'review')->assertStatus(409);
        $this->getJson('/api/learning-sessions/continue')->assertJsonPath('data.0.completed', 1);
        CarbonImmutable::setTestNow(CarbonImmutable::now('UTC')->addDay());
        $this->assertSame($id, $this->startCards());
        $this->action($id, $second, 'reveal')->assertOk();
        $this->action($id, $second, 'review')->assertOk()->assertJsonPath('data.progress_percent', 100);
        $this->action($id, $second, 'review')->assertOk();
        $this->getJson('/api/learning-sessions/continue')->assertJsonCount(0, 'data');
        $this->assertSame(2, $user->learningActivities()->where('activity_type', 'flashcard_review')->count());
        $this->assertSame(0, $user->learningActivities()->where('activity_type', 'flashcard_deck')->count());
    }

    public function test_navigation_persists_and_resets_reveal(): void
    {
        $this->login();
        $first = $this->card(); $second = $this->card('DNS lookup');
        $id = $this->startCards();
        $this->action($id, $first, 'reveal')->assertOk();
        $this->action($id, $first, 'hide')->assertOk()->assertJsonPath('data.revealed', false);
        $this->action($id, $first, 'review')->assertUnprocessable();
        $this->action($id, $first, 'reveal')->assertOk();
        $this->action($id, $first, 'next')->assertOk()->assertJsonPath('data.card.id', $second)->assertJsonPath('data.revealed', false);
        $this->getJson('/api/learning-sessions/'.$id)->assertJsonPath('data.position', 2);
        $this->action($id, $second, 'previous')->assertJsonPath('data.card.id', $first);
    }

    public function test_account_boundaries_and_untrusted_progress_are_rejected(): void
    {
        $owner = $this->login(); $card = $this->card(); $deck = $this->startCards();
        $quiz = $this->postJson('/api/practice-quiz/start')->json('data.id');
        $this->patchJson('/api/learning-sessions/'.$deck, ['action' => 'reveal', 'card_id' => $card, 'progress' => ['reviewed_ids' => [$card]]])->assertUnprocessable();
        $this->getJson('/api/learning-sessions/continue?user_id='.$owner->id)->assertUnprocessable();
        $this->patchJson('/api/learning-sessions/'.$quiz, ['action' => 'answer', 'answer' => 999])->assertUnprocessable();
        $this->patchJson('/api/learning-sessions/'.$quiz, ['action' => 'reveal', 'card_id' => $card])->assertUnprocessable();
        $this->login();
        foreach ([$deck, $quiz] as $id) {
            $this->getJson('/api/learning-sessions/'.$id)->assertNotFound();
            $this->patchJson('/api/learning-sessions/'.$id, ['action' => 'answer', 'answer' => 1])->assertNotFound();
        }
        $this->postJson('/api/learning-sessions/flashcards', ['card_id' => $card])->assertNotFound();
        $this->getJson('/api/learning-sessions/continue')->assertJsonCount(0, 'data');
    }

    public function test_recent_list_is_limited_ordered_paginated_and_excludes_completed(): void
    {
        $user = $this->login(); $this->card(); $deck = $this->startCards();
        CarbonImmutable::setTestNow(CarbonImmutable::now('UTC')->addMinute());
        $quiz = $this->postJson('/api/practice-quiz/start')->json('data.id');
        $this->getJson('/api/learning-sessions/continue')->assertJsonCount(2, 'data')->assertJsonPath('data.0.id', $quiz);
        $this->getJson('/api/learning-sessions/continue?per_page=1&page=2')->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $deck)->assertJsonPath('meta.last_page', 2);
        $this->getJson('/api/learning-sessions/continue?per_page=100')->assertUnprocessable();
        $this->postJson('/api/practice-quiz/'.$quiz.'/complete', ['answer' => 1])->assertOk();
        CarbonImmutable::setTestNow(CarbonImmutable::now('UTC')->addMinute());
        $this->getJson('/api/learning-sessions/'.$deck)->assertOk();
        $this->getJson('/api/learning-sessions/continue')->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $deck);
        $this->assertSame(1, $user->learningSessions()->whereNotNull('completed_at')->count());
    }

    public function test_deleted_cards_do_not_block_remaining_reviews_or_award_fake_activity(): void
    {
        $user = $this->login(); $first = $this->card(); $second = $this->card('DNS lookup'); $id = $this->startCards();
        $this->deleteJson('/api/flashcards/'.$first)->assertNoContent();
        $this->getJson('/api/learning-sessions/'.$id)->assertOk()->assertJsonPath('data.card.id', $second)->assertJsonPath('data.total', 1);
        $this->deleteJson('/api/flashcards/'.$second)->assertNoContent();
        $this->getJson('/api/learning-sessions/'.$id)->assertOk()->assertJsonPath('data.total', 0);
        $this->getJson('/api/learning-sessions/continue')->assertJsonCount(0, 'data');
        $this->assertSame(0, $user->learningActivities()->where('activity_type', 'flashcard_review')->count());
    }

    public function test_new_cards_after_a_completed_set_can_be_reviewed_the_same_day(): void
    {
        $this->login(); $first = $this->card(); $id = $this->startCards();
        $this->action($id, $first, 'reveal')->assertOk();
        $this->action($id, $first, 'review')->assertOk();
        $this->assertSame($id, $this->startCards());
        $second = $this->card('DNS lookup'); $new = $this->startCards();
        $this->assertNotSame($id, $new);
        $this->getJson('/api/learning-sessions/'.$new)->assertJsonPath('data.completed', 1)->assertJsonPath('data.card.id', $second);
    }

    public function test_unfinished_progress_survives_logout_and_login(): void
    {
        $password = 'TestingPass123!';
        $user = User::factory()->create(['password' => $password]);
        $this->postJson('/login', ['email' => $user->email, 'password' => $password])->assertOk();
        $card = $this->card(); $id = $this->startCards();
        $this->action($id, $card, 'reveal')->assertOk();
        $this->postJson('/logout')->assertNoContent(); Auth::forgetGuards();
        $this->getJson('/api/learning-sessions/continue')->assertUnauthorized();
        $this->postJson('/login', ['email' => $user->email, 'password' => $password])->assertOk();
        $this->getJson('/api/learning-sessions/'.$id)->assertJsonPath('data.card.id', $card)->assertJsonPath('data.revealed', true);
        $this->assertSame(1, LearningSession::where('activity_type', 'flashcard_deck')->count());
    }
}
