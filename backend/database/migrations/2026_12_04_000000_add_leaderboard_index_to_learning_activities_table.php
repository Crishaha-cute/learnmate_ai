<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('learning_activities', function (Blueprint $table) {
            $table->index(['occurred_at', 'user_id', 'reward_xp'], 'learning_activities_period_leaderboard_idx');
        });
    }

    public function down(): void
    {
        Schema::table('learning_activities', function (Blueprint $table) {
            $table->dropIndex('learning_activities_period_leaderboard_idx');
        });
    }
};
