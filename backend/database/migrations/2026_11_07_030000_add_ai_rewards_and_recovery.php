<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('password_reset_tokens')) {
            Schema::create('password_reset_tokens', function (Blueprint $table) {
                $table->string('email')->primary();
                $table->string('token');
                $table->timestamp('created_at')->nullable();
            });
        }
        Schema::table('users', fn (Blueprint $table) => $table->unsignedInteger('coins')->default(0));
        Schema::table('pets', function (Blueprint $table) {
            $table->string('theme', 24)->default('lavender');
            $table->string('accessory', 24)->nullable();
        });
        Schema::table('learning_activities', fn (Blueprint $table) => $table->unsignedInteger('reward_xp')->default(0));
        Schema::create('reward_claims', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('task', 40);
            $table->date('day');
            $table->unsignedInteger('coins');
            $table->timestamps();
            $table->unique(['user_id', 'task', 'day']);
        });
        Schema::create('pet_cosmetics', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('item', 40);
            $table->unsignedInteger('cost');
            $table->timestamps();
            $table->unique(['user_id', 'item']);
        });
        Schema::create('generated_quizzes', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('study_material_id')->nullable()->constrained()->nullOnDelete();
            $table->string('title', 200);
            $table->string('difficulty', 12);
            $table->json('formats');
            $table->json('questions');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('generated_quizzes');
        Schema::dropIfExists('pet_cosmetics');
        Schema::dropIfExists('reward_claims');
        Schema::table('learning_activities', fn (Blueprint $table) => $table->dropColumn('reward_xp'));
        Schema::table('pets', fn (Blueprint $table) => $table->dropColumn(['theme', 'accessory']));
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn('coins'));
        // Recovery tokens are retained when rolling back this feature migration.
    }
};
