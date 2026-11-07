<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('learning_sessions', function (Blueprint $table) {
            $table->json('progress')->nullable();
            $table->index(['user_id', 'completed_at', 'updated_at'], 'learning_continue_recent');
        });
    }

    public function down(): void
    {
        Schema::table('learning_sessions', function (Blueprint $table) {
            $table->dropIndex('learning_continue_recent');
            $table->dropColumn('progress');
        });
    }
};
