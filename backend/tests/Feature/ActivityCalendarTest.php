<?php

namespace Tests\Feature;

use App\Models\LearningSession;
use App\Models\User;
use App\Services\ActivityCalendar;
use Carbon\CarbonImmutable;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

class ActivityCalendarTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        if (config('database.default') !== 'sqlite' || config('database.connections.sqlite.database') !== ':memory:') {
            throw new \LogicException('Activity tests require isolated in-memory SQLite.');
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

    private function card(): string
    {
        $id = (string) Str::uuid();
        $this->postJson('/api/flashcards', ['id' => $id, 'front' => 'Capital of France?', 'back' => 'Paris'])->assertCreated();

        return $id;
    }

    private function startCard(string $id): string
    {
        return $this->postJson('/api/learning-sessions', ['source_type' => 'flashcard', 'source_id' => $id])->assertOk()->json('data.id');
    }

    public function test_calendar_and_completion_routes_require_authentication(): void
    {
        $this->getJson('/api/progress/activity-calendar')->assertUnauthorized();
        $this->getJson('/api/flashcards')->assertUnauthorized();
        foreach (['/api/learning-sessions', '/api/learning-sessions/example/reveal', '/api/learning-sessions/example/complete', '/api/practice-quiz/start', '/api/practice-quiz/check', '/api/practice-quiz/example/complete', '/api/flashcards'] as $url) {
            $this->postJson($url)->assertUnauthorized();
        }
        $this->patchJson('/api/progress/timezone', ['timezone' => 'UTC'])->assertUnauthorized();
    }

    public function test_empty_calendar_has_365_real_dates_and_reads_never_create_activity(): void
    {
        $this->login();
        $response = $this->getJson('/api/progress/activity-calendar?days=365')->assertOk()
            ->assertJsonPath('data.timezone', 'Asia/Manila')->assertJsonPath('data.start_date', '2025-11-08')
            ->assertJsonPath('data.end_date', '2026-11-07')->assertJsonPath('data.total_active_days', 0)
            ->assertJsonPath('data.current_streak', 0)->assertJsonPath('data.longest_streak', 0)->assertJsonCount(365, 'data.days');
        $this->assertSame(365, count(array_unique(array_column($response->json('data.days'), 'date'))));
        $this->getJson('/api/progress/activity-calendar')->assertOk();
        $this->assertDatabaseCount('learning_activities', 0);
    }

    public function test_flashcard_completion_requires_reveal_and_is_idempotent(): void
    {
        $user = $this->login();
        $card = $this->card();
        $session = $this->startCard($card);
        $this->assertSame($session, $this->startCard($card));
        $this->postJson('/api/learning-sessions/'.$session.'/complete')->assertUnprocessable();
        $this->assertSame(0, $user->learningActivities()->where('activity_type', 'flashcard_review')->count());
        $this->postJson('/api/learning-sessions/'.$session.'/reveal')->assertOk();
        $this->postJson('/api/learning-sessions/'.$session.'/complete', ['count' => 999])->assertUnprocessable();
        $this->postJson('/api/learning-sessions/'.$session.'/complete')->assertOk();
        $this->postJson('/api/learning-sessions/'.$session.'/complete')->assertOk();
        $this->assertSame(1, $user->learningActivities()->where('activity_type', 'flashcard_review')->count());
        $this->getJson('/api/progress/activity-calendar?days=1')->assertJsonPath('data.days.0.flashcard_reviews', 1)->assertJsonPath('data.days.0.daily_tasks', 1);
    }

    public function test_three_distinct_reviews_complete_daily_learning_task_once(): void
    {
        $user = $this->login();
        for ($i = 0; $i < 4; $i++) {
            $session = $this->startCard($this->card());
            $this->postJson('/api/learning-sessions/'.$session.'/reveal')->assertOk();
            $this->postJson('/api/learning-sessions/'.$session.'/complete')->assertOk();
        }
        $this->assertSame(1, $user->learningActivities()->where('source_id', 'review-cards:2026-11-07')->count());
        $this->assertSame(1, $user->learningActivities()->where('source_id', 'create-card:2026-11-07')->count());
        $this->getJson('/api/progress/activity-calendar?days=1')->assertJsonPath('data.days.0.total_activities', 6)->assertJsonPath('data.days.0.intensity', 3);
    }

    public function test_practice_quiz_is_graded_and_counted_on_valid_submission_only(): void
    {
        $user = $this->login();
        $start = $this->postJson('/api/practice-quiz/start')->assertOk()->assertJsonMissingPath('data.answer');
        $session = $start->json('data.id');
        $this->assertDatabaseCount('learning_activities', 0);
        $this->postJson('/api/practice-quiz/'.$session.'/complete')->assertUnprocessable();
        $this->postJson('/api/practice-quiz/'.$session.'/complete', ['answer' => 999])->assertUnprocessable();
        $this->postJson('/api/practice-quiz/'.$session.'/complete', ['answer' => 1])->assertOk()->assertJsonPath('data.result.correct', true);
        $this->postJson('/api/practice-quiz/'.$session.'/complete', ['answer' => 0])->assertOk()->assertJsonPath('data.result.answer', 1);
        $this->assertSame(1, $user->learningActivities()->where('activity_type', 'quiz')->count());
    }

    public function test_material_review_requires_owned_source_and_valid_study_duration(): void
    {
        $user = $this->login();
        $material = $user->studyMaterials()->create(['title' => 'Study notes', 'type' => 'note', 'content' => 'Real content']);
        $this->getJson('/api/study-materials/'.$material->id)->assertOk();
        $this->assertDatabaseCount('learning_activities', 0);
        $session = $this->postJson('/api/learning-sessions', ['source_type' => 'study_material', 'source_id' => (string) $material->id])->assertOk()->json('data.id');
        $this->postJson('/api/learning-sessions/'.$session.'/complete')->assertUnprocessable();
        CarbonImmutable::setTestNow(CarbonImmutable::now('UTC')->addSeconds(31));
        $this->postJson('/api/learning-sessions/'.$session.'/complete')->assertOk();
        $this->postJson('/api/learning-sessions/'.$session.'/complete')->assertOk();
        $this->assertSame(1, $user->learningActivities()->where('activity_type', 'study_session')->count());
    }

    public function test_document_upload_daily_task_is_derived_from_successful_uploads(): void
    {
        $this->login();
        Storage::fake('materials');
        for ($i = 0; $i < 2; $i++) {
            $this->postJson('/api/study-materials', ['title' => 'Lesson', 'type' => 'txt', 'file' => UploadedFile::fake()->createWithContent('lesson.txt', 'Photosynthesis converts light into chemical energy.')])->assertCreated();
        }
        $this->assertDatabaseCount('learning_activities', 1);
        $this->getJson('/api/progress/activity-calendar?days=1')->assertJsonPath('data.days.0.daily_tasks', 1)->assertJsonPath('data.days.0.study_sessions', 0);
    }

    public function test_users_cannot_read_or_complete_another_users_sources(): void
    {
        $owner = $this->login();
        $card = $this->card();
        $session = $this->startCard($card);
        $quiz = $this->postJson('/api/practice-quiz/start')->json('data.id');
        $viewer = $this->login();
        $this->postJson('/api/learning-sessions', ['source_type' => 'flashcard', 'source_id' => $card])->assertNotFound();
        $this->postJson('/api/learning-sessions/'.$session.'/reveal')->assertNotFound();
        $this->postJson('/api/learning-sessions/'.$session.'/complete')->assertNotFound();
        $this->postJson('/api/practice-quiz/'.$quiz.'/complete', ['answer' => 1])->assertNotFound();
        $this->deleteJson('/api/flashcards/'.$card)->assertNotFound();
        $this->getJson('/api/flashcards')->assertJsonCount(0, 'data');
        $this->getJson('/api/progress/activity-calendar?user_id='.$owner->id)->assertUnprocessable();
        $this->getJson('/api/progress/activity-calendar')->assertJsonPath('data.total_active_days', 0);
        $this->assertSame(0, $viewer->learningActivities()->count());
    }

    public function test_timezone_boundaries_and_streak_across_year_boundary(): void
    {
        $user = $this->login();
        CarbonImmutable::setTestNow(CarbonImmutable::parse('2027-01-02 01:00:00', 'UTC'));
        foreach (['2026-12-29 16:01:00', '2026-12-30 16:01:00', '2026-12-31 16:01:00'] as $index => $date) {
            $user->learningActivities()->create(['activity_type' => 'quiz', 'source_type' => 'test_quiz', 'source_id' => (string) $index, 'occurred_at' => $date]);
        }
        $this->getJson('/api/progress/activity-calendar?days=4')->assertJsonPath('data.days.0.date', '2026-12-30')->assertJsonPath('data.days.0.quizzes', 1)
            ->assertJsonPath('data.days.3.total_activities', 0)->assertJsonPath('data.current_streak', 3)->assertJsonPath('data.longest_streak', 3);
        $this->patchJson('/api/progress/timezone', ['timezone' => 'America/New_York'])->assertOk();
        $this->getJson('/api/progress/activity-calendar?days=5')->assertJsonPath('data.timezone', 'America/New_York')->assertJsonPath('data.end_date', '2027-01-01')->assertJsonPath('data.current_streak', 3);
        $this->assertDatabaseCount('learning_activities', 3);
    }

    public function test_intensity_thresholds_and_invalid_parameters(): void
    {
        $user = $this->login();
        foreach ([0, 1, 2, 3, 4, 6, 7] as $index => $count) {
            for ($event = 0; $event < $count; $event++) {
                $user->learningActivities()->create(['activity_type' => 'quiz', 'source_type' => 'test', 'source_id' => $index.':'.$event, 'occurred_at' => CarbonImmutable::now('UTC')->subDays(6 - $index)]);
            }
        }
        $response = $this->getJson('/api/progress/activity-calendar?days=7')->assertOk();
        $this->assertSame([0, 1, 2, 2, 3, 3, 4], array_column($response->json('data.days'), 'intensity'));
        foreach (['0', '-1', '366', 'abc', '2.5'] as $days) {
            $this->getJson('/api/progress/activity-calendar?days='.$days)->assertUnprocessable();
        }
        $this->patchJson('/api/progress/timezone', ['timezone' => 'Not/A_Timezone'])->assertUnprocessable();
    }

    public function test_completed_records_survive_logout_and_login(): void
    {
        $password = 'StrongPass123';
        $user = User::factory()->create(['password' => $password]);
        $this->postJson('/login', ['email' => $user->email, 'password' => $password])->assertOk();
        $quiz = $this->postJson('/api/practice-quiz/start')->assertOk()->json('data.id');
        $this->postJson('/api/practice-quiz/'.$quiz.'/complete', ['answer' => 1])->assertOk();
        $this->postJson('/logout')->assertNoContent();
        Auth::forgetGuards();
        $this->getJson('/api/progress/activity-calendar')->assertUnauthorized();
        $this->postJson('/login', ['email' => $user->email, 'password' => $password])->assertOk();
        $this->getJson('/api/progress/activity-calendar?days=1')->assertJsonPath('data.days.0.quizzes', 1);
        $this->assertSame(1, LearningSession::whereNotNull('completed_at')->count());
    }

    public function test_stale_sessions_cannot_be_completed_on_another_study_day(): void
    {
        $user = $this->login();
        $card = $this->card();
        $old = $this->startCard($card);
        $this->postJson('/api/learning-sessions/'.$old.'/reveal')->assertOk();
        CarbonImmutable::setTestNow(CarbonImmutable::now('UTC')->addDay());
        $this->postJson('/api/learning-sessions/'.$old.'/complete')->assertUnprocessable();
        $fresh = $this->startCard($card);
        $this->assertNotSame($old, $fresh);
        $this->postJson('/api/learning-sessions/'.$fresh.'/reveal')->assertOk();
        $this->postJson('/api/learning-sessions/'.$fresh.'/complete')->assertOk();
        $this->assertSame(1, $user->learningActivities()->where('activity_type', 'flashcard_review')->count());
        $this->postJson('/api/learning-sessions', ['source_type' => 'daily_task', 'source_id' => 'feed-pet'])->assertUnprocessable();
    }

    public function test_longest_streak_uses_all_history_and_future_activity_is_excluded(): void
    {
        $user = $this->login();
        foreach (['2024-12-30', '2024-12-31', '2025-01-01', '2025-01-02', '2026-11-05', '2026-11-06', '2026-11-08'] as $index => $date) {
            $user->learningActivities()->create(['activity_type' => 'quiz', 'source_type' => 'test', 'source_id' => (string) $index, 'occurred_at' => $date.' 04:00:00']);
        }
        $this->getJson('/api/progress/activity-calendar?days=3')->assertJsonPath('data.current_streak', 2)
            ->assertJsonPath('data.longest_streak', 4)->assertJsonPath('data.total_active_days', 2)
            ->assertJsonPath('data.days.2.total_activities', 0);
    }

    public function test_dst_does_not_split_or_skip_local_calendar_dates(): void
    {
        $user = $this->login();
        $user->forceFill(['timezone' => 'America/New_York'])->save();
        CarbonImmutable::setTestNow(CarbonImmutable::parse('2026-03-09 20:00:00', 'UTC'));
        foreach (['2026-03-07 17:00:00', '2026-03-08 06:59:00', '2026-03-08 07:01:00', '2026-03-09 16:00:00'] as $index => $date) {
            $user->learningActivities()->create(['activity_type' => 'quiz', 'source_type' => 'test', 'source_id' => (string) $index, 'occurred_at' => $date]);
        }
        $this->getJson('/api/progress/activity-calendar?days=3')->assertJsonPath('data.current_streak', 3)
            ->assertJsonPath('data.longest_streak', 3)->assertJsonPath('data.days.1.date', '2026-03-08')
            ->assertJsonPath('data.days.1.quizzes', 2);
    }

    public function test_practice_only_retries_and_errors_do_not_create_activity_or_expose_details(): void
    {
        $this->login();
        $this->postJson('/api/practice-quiz/check', ['answer' => 1])->assertOk()->assertJsonPath('data.correct', true);
        $this->assertDatabaseCount('learning_activities', 0);
        $this->mock(ActivityCalendar::class)->shouldReceive('forUser')->once()->andThrow(new \RuntimeException('Private database trace'));
        $response = $this->getJson('/api/progress/activity-calendar')->assertStatus(500)
            ->assertExactJson(['message' => 'Your request could not be completed. Please try again.']);
        $this->assertStringNotContainsString('Private database trace', $response->getContent());
    }
}
