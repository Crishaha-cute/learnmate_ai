<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('pet_accessories', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('name', 80);
            $table->string('description', 255);
            $table->string('category', 32)->index();
            $table->string('image_url', 255);
            $table->unsignedInteger('price');
            $table->string('rarity', 24)->index();
            $table->integer('layer_order')->default(10);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('user_pet_accessories', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('accessory_id', 64);
            $table->unsignedInteger('purchased_price');
            $table->timestamp('purchased_at');
            $table->timestamps();

            $table->foreign('accessory_id')->references('id')->on('pet_accessories')->cascadeOnDelete();
            $table->unique(['user_id', 'accessory_id']);
        });

        Schema::create('pet_equipped_accessories', function (Blueprint $table) {
            $table->id();
            $table->foreignId('pet_id')->constrained('pets')->cascadeOnDelete();
            $table->string('category', 32);
            $table->string('accessory_id', 64);
            $table->timestamps();

            $table->foreign('accessory_id')->references('id')->on('pet_accessories')->cascadeOnDelete();
            $table->unique(['pet_id', 'category']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('pet_equipped_accessories');
        Schema::dropIfExists('user_pet_accessories');
        Schema::dropIfExists('pet_accessories');
    }
};
