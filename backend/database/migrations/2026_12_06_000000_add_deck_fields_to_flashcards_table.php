<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('flashcards', function (Blueprint $table) {
            $table->string('deck_id', 64)->nullable()->after('client_id')->index();
            $table->string('deck_title', 200)->nullable()->after('deck_id');
        });
    }

    public function down(): void
    {
        Schema::table('flashcards', function (Blueprint $table) {
            $table->dropIndex(['deck_id']);
            $table->dropColumn(['deck_id', 'deck_title']);
        });
    }
};
