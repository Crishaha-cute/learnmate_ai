<?php

namespace Database\Seeders;

use App\Services\PetAccessoryCatalog;
use Illuminate\Database\Seeder;

class PetAccessorySeeder extends Seeder
{
    public function run(): void
    {
        PetAccessoryCatalog::seed();
    }
}
