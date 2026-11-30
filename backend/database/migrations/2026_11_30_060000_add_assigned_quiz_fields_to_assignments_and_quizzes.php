<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('assignments', function (Blueprint $table) {
            $table->foreignId('classroom_material_id')
                ->nullable()
                ->after('teacher_id')
                ->constrained('classroom_materials')
                ->nullOnDelete();
            $table->uuid('generated_quiz_id')
                ->nullable()
                ->after('classroom_material_id');
            $table->text('instructions')->nullable()->after('title');
            $table->string('difficulty', 16)->default('medium')->after('status');
            $table->json('question_types')->nullable()->after('difficulty');
            $table->unsignedInteger('question_count')->default(10)->after('question_types');
            $table->unsignedInteger('time_limit_minutes')->nullable()->after('question_count');
            $table->unsignedInteger('allowed_attempts')->default(1)->after('time_limit_minutes');
            $table->boolean('shuffle_questions')->default(false)->after('allowed_attempts');
            $table->boolean('shuffle_choices')->default(false)->after('shuffle_questions');
            $table->timestamp('starts_at')->nullable()->after('shuffle_choices');
            $table->timestamp('published_at')->nullable()->after('due_at');
            $table->timestamp('closed_at')->nullable()->after('published_at');

            $table->foreign('generated_quiz_id')
                ->references('id')
                ->on('generated_quizzes')
                ->nullOnDelete();
        });

        Schema::table('learning_sessions', function (Blueprint $table) {
            $table->foreignId('assignment_id')
                ->nullable()
                ->after('source_id')
                ->constrained('assignments')
                ->nullOnDelete();

            $table->index(['assignment_id', 'user_id']);
        });
    }

    public function down(): void
    {
        Schema::table('learning_sessions', function (Blueprint $table) {
            $table->dropIndex(['assignment_id', 'user_id']);
            $table->dropConstrainedForeignId('assignment_id');
        });

        Schema::table('assignments', function (Blueprint $table) {
            $table->dropForeign(['generated_quiz_id']);
            $table->dropConstrainedForeignId('classroom_material_id');
            $table->dropColumn([
                'generated_quiz_id',
                'instructions',
                'difficulty',
                'question_types',
                'question_count',
                'time_limit_minutes',
                'allowed_attempts',
                'shuffle_questions',
                'shuffle_choices',
                'starts_at',
                'published_at',
                'closed_at',
            ]);
        });
    }
};
