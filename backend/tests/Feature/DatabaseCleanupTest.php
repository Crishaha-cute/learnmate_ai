<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class DatabaseCleanupTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        if (config('database.default') !== 'sqlite' || config('database.connections.sqlite.database') !== ':memory:') {
            throw new \LogicException('Cleanup tests require isolated in-memory SQLite.');
        }
        $this->artisan('migrate', ['--no-interaction' => true])->assertExitCode(0);
        // Recreate the state immediately after the historical cleanup migration.
        // The newer recovery feature now intentionally restores this table.
        Schema::dropIfExists('password_reset_tokens');
    }

    public function test_cleanup_preserves_authentication_tables_and_can_restore_unused_schemas(): void
    {
        foreach (['users', 'sessions', 'cache', 'cache_locks', 'migrations'] as $table) {
            $this->assertTrue(Schema::hasTable($table));
        }

        $cleanup = require database_path('migrations/2026_11_05_020000_remove_unused_auth_scaffold_tables.php');
        $cleanup->down();
        foreach (['jobs', 'job_batches', 'failed_jobs', 'password_reset_tokens'] as $table) {
            $this->assertTrue(Schema::hasTable($table));
        }
        $cleanup->up();
        foreach (['jobs', 'job_batches', 'failed_jobs', 'password_reset_tokens'] as $table) {
            $this->assertFalse(Schema::hasTable($table));
        }
    }

    public function test_non_empty_target_aborts_before_removing_any_table(): void
    {
        $cleanup = require database_path('migrations/2026_11_05_020000_remove_unused_auth_scaffold_tables.php');
        $cleanup->down();
        DB::table('password_reset_tokens')->insert(['email' => 'cleanup-test@example.test', 'token' => 'test-only', 'created_at' => now()]);

        try {
            $cleanup->up();
            $this->fail('Cleanup must reject non-empty tables.');
        } catch (\RuntimeException $exception) {
            $this->assertStringContainsString('non-empty', $exception->getMessage());
        }
        foreach (['jobs', 'job_batches', 'failed_jobs', 'password_reset_tokens'] as $table) {
            $this->assertTrue(Schema::hasTable($table));
        }
        $this->assertDatabaseCount('password_reset_tokens', 1);
    }

    public function test_database_queue_configuration_prevents_cleanup(): void
    {
        $cleanup = require database_path('migrations/2026_11_05_020000_remove_unused_auth_scaffold_tables.php');
        $cleanup->down();
        config(['queue.default' => 'database']);

        try {
            $cleanup->up();
            $this->fail('Cleanup must reject a database queue connection.');
        } catch (\RuntimeException $exception) {
            $this->assertStringContainsString('QUEUE_CONNECTION=sync', $exception->getMessage());
        }
        $this->assertTrue(Schema::hasTable('jobs'));
    }
}
