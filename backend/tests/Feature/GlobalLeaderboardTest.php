<?php

namespace Tests\Feature;

use App\Models\Classroom;
use App\Models\ClassroomEnrollment;
use App\Models\LearningActivity;
use App\Models\LearningSession;
use App\Models\User;
use App\Services\LearningActivityRecorder;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class GlobalLeaderboardTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        if (config('database.default') !== 'sqlite' || config('database.connections.sqlite.database') !== ':memory:') {
            throw new \LogicException('Feature tests require isolated SQLite.');
        }
        $this->artisan('migrate', ['--no-interaction' => true])->assertExitCode(0);
        CarbonImmutable::setTestNow(CarbonImmutable::parse('2026-12-04 12:00:00', 'Asia/Manila'));
    }

    protected function tearDown(): void
    {
        CarbonImmutable::setTestNow();
        parent::tearDown();
    }

    private function createStudent(string $name, string $species = 'dragon', int $level = 1, int $xp = 0): User
    {
        $user = User::factory()->create(['name' => $name, 'role' => User::ROLE_STUDENT]);
        $user->pet()->create(['species' => $species, 'name' => "{$name}Pet", 'level' => $level, 'xp' => $xp]);

        return $user;
    }

    private function awardActivity(User $user, int $xp, CarbonImmutable $occurredAtManila, string $suffix = ''): void
    {
        $activity = $user->learningActivities()->create([
            'activity_type' => 'quiz',
            'source_type' => 'learning_session',
            'source_id' => 'sess-'.$user->id.'-'.$occurredAtManila->timestamp.'-'.$suffix,
            'occurred_at' => $occurredAtManila->utc(),
        ]);
        $activity->forceFill(['reward_xp' => $xp])->save();
    }

    public function test_unauthenticated_and_invalid_period_requests_are_rejected(): void
    {
        $this->getJson('/api/leaderboard')->assertUnauthorized();
        $this->getJson('/api/leaderboard/me')->assertUnauthorized();

        $student = $this->createStudent('Alice');
        $this->actingAs($student, 'sanctum');
        $this->getJson('/api/leaderboard?period=invalid_period')->assertUnprocessable();
    }

    public function test_new_user_with_zero_xp_and_no_activity_is_ranked_without_exposing_email(): void
    {
        $student = $this->createStudent('ZeroUser');
        $this->actingAs($student, 'sanctum');

        $res = $this->getJson('/api/leaderboard?period=all_time')
            ->assertOk()
            ->assertJsonPath('my_ranking.eligible', true)
            ->assertJsonPath('my_ranking.rank', 1)
            ->assertJsonPath('my_ranking.total_xp', 0)
            ->assertJsonPath('my_ranking.current_streak', 0)
            ->assertJsonCount(1, 'rankings');

        $this->assertArrayNotHasKey('email', $res->json('rankings.0'));
        $this->assertStringNotContainsString($student->email, $res->getContent());
    }

    public function test_rankings_tie_breaking_periods_and_pagination_outside_top_10(): void
    {
        $now = CarbonImmutable::now('Asia/Manila');

        // High XP user (earned last month -> only counts in all_time)
        $veteran = $this->createStudent('Veteran', 'owl', 5, 20);
        $this->awardActivity($veteran, 420, $now->subMonths(1), 'v1');

        // Active user today
        $todayStar = $this->createStudent('TodayStar', 'fox', 3, 10);
        $this->awardActivity($todayStar, 100, $now->subHours(2), 't1');

        // Two tied users this week
        $tiedA = $this->createStudent('TiedA', 'cat', 2, 0);
        $tiedB = $this->createStudent('TiedB', 'cat', 2, 0);
        $this->awardActivity($tiedA, 60, $now->startOfWeek(CarbonImmutable::MONDAY)->addHours(3), 'ta');
        $this->awardActivity($tiedB, 60, $now->startOfWeek(CarbonImmutable::MONDAY)->addHours(4), 'tb');

        // 8 more zero-XP users so total = 12 students (outside top 10)
        $zeros = [];
        for ($i = 1; $i <= 8; $i++) {
            $zeros[] = $this->createStudent("Learner{$i}");
        }
        $lastUser = $zeros[7];

        // Teacher should NOT appear in student rankings
        $teacher = User::factory()->create(['name' => 'Prof Smith', 'role' => User::ROLE_TEACHER]);

        // All-time check: Veteran (#1, 420), TodayStar (#2, 100), TiedA (#3, 60), TiedB (#4, 60)
        $this->actingAs($todayStar, 'sanctum');
        $this->getJson('/api/leaderboard?period=all_time&per_page=10')
            ->assertOk()
            ->assertJsonPath('rankings.0.display_name', 'Veteran')
            ->assertJsonPath('rankings.1.display_name', 'TodayStar')
            ->assertJsonPath('rankings.1.is_current_user', true)
            ->assertJsonPath('rankings.2.display_name', 'TiedA')
            ->assertJsonPath('rankings.3.display_name', 'TiedB')
            ->assertJsonPath('my_ranking.rank', 2)
            ->assertJsonPath('my_ranking.xp_to_next_rank', 320)
            ->assertJsonPath('meta.total', 12);

        // Today check: TodayStar is #1 (100 XP), Veteran is 0 XP today
        $this->getJson('/api/leaderboard?period=today&per_page=10')
            ->assertOk()
            ->assertJsonPath('rankings.0.display_name', 'TodayStar')
            ->assertJsonPath('rankings.0.total_xp', 100)
            ->assertJsonPath('my_ranking.rank', 1);

        // This week check: TodayStar (100), TiedA (60), TiedB (60)
        $this->getJson('/api/leaderboard?period=this_week&per_page=10')
            ->assertOk()
            ->assertJsonPath('rankings.0.display_name', 'TodayStar')
            ->assertJsonPath('rankings.1.total_xp', 60);

        // This month check: TodayStar (100) ahead of Veteran (0 this month)
        $this->getJson('/api/leaderboard?period=this_month&per_page=10')
            ->assertOk()
            ->assertJsonPath('rankings.0.display_name', 'TodayStar');

        // User outside top 10 still sees own rank on page 1 and /me
        $this->actingAs($lastUser, 'sanctum');
        $this->getJson('/api/leaderboard?period=all_time&per_page=10')
            ->assertOk()
            ->assertJsonCount(10, 'rankings')
            ->assertJsonPath('my_ranking.rank', 12);

        $this->getJson('/api/leaderboard/me?period=all_time')
            ->assertOk()
            ->assertJsonPath('my_ranking.rank', 12);

        // Teacher gets eligible=false
        $this->actingAs($teacher, 'sanctum');
        $this->getJson('/api/leaderboard/me?period=all_time')
            ->assertOk()
            ->assertJsonPath('my_ranking.eligible', false)
            ->assertJsonPath('my_ranking.rank', null);
    }

    public function test_earning_xp_updates_global_ranking_and_classroom_leaderboard_stays_independent(): void
    {
        $teacher = User::factory()->create(['name' => 'Teacher', 'role' => User::ROLE_TEACHER]);
        $alice = $this->createStudent('Alice');
        $bob = $this->createStudent('Bob');

        $classroom = Classroom::create([
            'teacher_id' => $teacher->id,
            'name' => 'Class 1',
            'subject' => 'CS',
            'join_code' => 'CLS12345',
            'join_code_enabled' => true,
        ]);
        ClassroomEnrollment::create(['classroom_id' => $classroom->id, 'student_id' => $alice->id, 'status' => 'active']);

        // Bob is NOT in Classroom 1, earns 20 XP via LearningActivityRecorder
        $session = $bob->learningSessions()->create([
            'activity_type' => 'generated_quiz',
            'source_type' => 'generated_quiz',
            'source_id' => 'gq-1',
            'activity_date' => '2026-12-04',
            'title' => 'Quiz 1',
            'started_at' => now(),
            'completed_at' => now(),
        ]);
        app(LearningActivityRecorder::class)->completedSession($bob, $session);

        // Global leaderboard ranks Bob #1 (20 XP) above Alice (0 XP)
        $this->actingAs($alice, 'sanctum');
        $this->getJson('/api/leaderboard?period=all_time')
            ->assertOk()
            ->assertJsonPath('rankings.0.display_name', 'Bob')
            ->assertJsonPath('rankings.0.total_xp', 20)
            ->assertJsonPath('rankings.1.display_name', 'Alice')
            ->assertJsonPath('my_ranking.rank', 2)
            ->assertJsonPath('my_ranking.xp_to_next_rank', 20);

        // Classroom leaderboard still only contains enrolled student Alice
        $this->getJson("/api/student/classrooms/{$classroom->id}/leaderboard")
            ->assertOk()
            ->assertJsonCount(1, 'leaderboard')
            ->assertJsonPath('leaderboard.0.name', 'Alice');
    }

    public function test_ai_assistant_receives_global_leaderboard_context(): void
    {
        config([
            'ai.gemini_chatbot_key' => 'test-chatbot-key',
            'ai.gemini_model' => 'gemini-3.8-flash',
        ]);
        Http::preventStrayRequests();

        $leader = $this->createStudent('TopLearner', 'owl', 4, 0);
        $this->awardActivity($leader, 250, CarbonImmutable::now('Asia/Manila')->subHour(), 'l1');

        $student = $this->createStudent('AskUser');
        $this->actingAs($student, 'sanctum');

        Http::fake(['generativelanguage.googleapis.com/*' => Http::response([
            'candidates' => [['finishReason' => 'STOP', 'content' => ['parts' => [['text' => json_encode(['answer' => 'You are rank #2, and TopLearner is #1 with 250 XP.'])]]]]],
        ])]);

        $this->postJson('/api/ai/assistant', ['question' => 'What is my global leaderboard rank?'])
            ->assertOk();

        Http::assertSent(fn ($req) => str_contains($req['contents'][0]['parts'][0]['text'], '"top_learners_all_time"')
            && str_contains($req['contents'][0]['parts'][0]['text'], 'TopLearner')
            && str_contains($req['contents'][0]['parts'][0]['text'], '"xp_to_next_rank":250'));
    }
}
