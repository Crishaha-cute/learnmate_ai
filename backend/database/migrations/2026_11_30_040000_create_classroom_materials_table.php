<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('classroom_materials', function (Blueprint $table) {
            $table->id();
            $table->foreignId('classroom_id')->constrained('classrooms')->cascadeOnDelete();
            $table->foreignId('uploaded_by')->constrained('users')->cascadeOnDelete();
            $table->string('title', 200);
            $table->text('description')->nullable();
            $table->string('file_path', 255);
            $table->string('original_filename', 255);
            $table->string('file_type', 16);
            $table->string('mime_type', 120);
            $table->unsignedBigInteger('file_size');
            $table->longText('extracted_text')->nullable();
            $table->string('extraction_status', 20)->default('complete');
            $table->string('extraction_error')->nullable();
            $table->timestamps();

            $table->index(['classroom_id', 'created_at']);
            $table->index(['uploaded_by', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('classroom_materials');
    }
};
