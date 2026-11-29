<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('avatar_path', 255)->nullable()->after('role');
            $table->string('display_name', 80)->nullable()->after('avatar_path');
            $table->string('professional_title', 120)->nullable()->after('display_name');
            $table->text('bio')->nullable()->after('professional_title');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['avatar_path', 'display_name', 'professional_title', 'bio']);
        });
    }
};
