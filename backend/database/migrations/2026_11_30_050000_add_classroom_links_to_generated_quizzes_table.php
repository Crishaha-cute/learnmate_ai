<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('generated_quizzes', function (Blueprint $table) {
            $table->foreignId('classroom_material_id')
                ->nullable()
                ->after('study_material_id')
                ->constrained('classroom_materials')
                ->nullOnDelete();
            $table->foreignId('classroom_id')
                ->nullable()
                ->after('classroom_material_id')
                ->constrained('classrooms')
                ->nullOnDelete();

            $table->index(['classroom_id', 'classroom_material_id']);
        });
    }

    public function down(): void
    {
        Schema::table('generated_quizzes', function (Blueprint $table) {
            $table->dropIndex(['classroom_id', 'classroom_material_id']);
            $table->dropConstrainedForeignId('classroom_id');
            $table->dropConstrainedForeignId('classroom_material_id');
        });
    }
};
