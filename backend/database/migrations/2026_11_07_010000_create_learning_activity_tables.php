<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('timezone', 64)->nullable();
        });
        Schema::create('flashcards', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->uuid('client_id');
            $table->text('front');
            $table->text('back');
            $table->timestamps();
            $table->unique(['user_id', 'client_id']);
        });
        Schema::create('learning_sessions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('activity_type', 24);
            $table->string('source_type', 24);
            $table->string('source_id', 64);
            $table->date('activity_date');
            $table->string('title', 200);
            $table->timestamp('started_at');
            $table->timestamp('revealed_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->json('result')->nullable();
            $table->timestamps();
            $table->unique(['user_id', 'activity_type', 'source_type', 'source_id', 'activity_date'], 'learning_session_daily_source');
        });
        Schema::create('learning_activities', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('activity_type', 24);
            $table->string('source_type', 24);
            $table->string('source_id', 80);
            $table->timestamp('occurred_at');
            $table->timestamps();
            $table->unique(['user_id', 'activity_type', 'source_type', 'source_id'], 'learning_activity_completion_unique');
            $table->index(['user_id', 'occurred_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('learning_activities');
        Schema::dropIfExists('learning_sessions');
        Schema::dropIfExists('flashcards');
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn('timezone'));
    }
};
