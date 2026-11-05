<?php

namespace Tests\Feature;

use App\Models\Pet;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class PetManagementTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        if (config('database.default') !== 'sqlite' || config('database.connections.sqlite.database') !== ':memory:') {
            throw new \LogicException('Pet tests require isolated in-memory SQLite.');
        }
        $this->artisan('migrate', ['--no-interaction' => true])->assertExitCode(0);
    }

    public function test_all_pet_routes_require_authentication(): void
    {
        $this->getJson('/api/pet')->assertUnauthorized();
        $this->postJson('/api/pet', ['species' => 'cat', 'name' => 'Mochi'])->assertUnauthorized();
        $this->patchJson('/api/pet', ['name' => 'New Name'])->assertUnauthorized();
    }

    public function test_missing_pet_has_consistent_empty_response(): void
    {
        $this->actingAs(User::factory()->create(), 'sanctum')->getJson('/api/pet')->assertOk()->assertExactJson(['pet' => null]);
        $this->patchJson('/api/pet', ['name' => 'Mochi'])->assertNotFound()->assertJsonPath('pet', null);
    }

    public function test_creation_assigns_session_owner_and_server_defaults(): void
    {
        $user = User::factory()->create();
        $this->actingAs($user, 'sanctum')->postJson('/api/pet', ['species' => 'dragon', 'name' => '  Draco  '])->assertCreated()->assertJsonPath('pet.name', 'Draco')->assertJsonPath('pet.species', 'dragon')->assertJsonPath('pet.level', 1)->assertJsonPath('pet.xp', 0)->assertJsonMissingPath('pet.user_id');
        $this->assertDatabaseHas('pets', ['user_id' => $user->id, 'name' => 'Draco', 'level' => 1, 'xp' => 0]);
        $this->assertTrue($user->fresh()->pet->user->is($user));
    }

    public function test_every_supported_species_can_be_created(): void
    {
        foreach (Pet::SPECIES as $species) {
            $this->actingAs(User::factory()->create(), 'sanctum')->postJson('/api/pet', ['species' => $species, 'name' => 'A'])->assertCreated()->assertJsonPath('pet.species', $species);
        }
        $this->assertDatabaseCount('pets', 6);
    }

    public function test_species_and_name_validation_rejects_invalid_payloads(): void
    {
        $this->actingAs(User::factory()->create(), 'sanctum');
        foreach (['wolf', 'Cat', '', null, ['cat']] as $species) {
            $this->postJson('/api/pet', ['species' => $species, 'name' => 'Mochi'])->assertUnprocessable()->assertJsonValidationErrors('species');
        }
        foreach (['', '   ', str_repeat('x', 21), null, ['Mochi']] as $name) {
            $this->postJson('/api/pet', ['species' => 'cat', 'name' => $name])->assertUnprocessable()->assertJsonValidationErrors('name');
        }
        $this->assertDatabaseCount('pets', 0);
    }

    public function test_create_rejects_client_owned_ids_and_reward_fields_even_null(): void
    {
        $this->actingAs(User::factory()->create(), 'sanctum');
        foreach (['id', 'user_id', 'level', 'xp', 'created_at', 'updated_at'] as $field) {
            foreach ([null, 999] as $value) {
                $this->postJson('/api/pet', ['species' => 'fox', 'name' => 'Mochi', $field => $value])->assertUnprocessable()->assertJsonValidationErrors($field);
            }
        }
        $this->assertDatabaseCount('pets', 0);
    }

    public function test_second_pet_creation_returns_conflict_without_overwriting(): void
    {
        $user = User::factory()->create();
        $this->actingAs($user, 'sanctum')->postJson('/api/pet', ['species' => 'rabbit', 'name' => 'First'])->assertCreated();
        $this->postJson('/api/pet', ['species' => 'dog', 'name' => 'Second'])->assertStatus(409);
        $this->assertDatabaseCount('pets', 1);
        $this->assertDatabaseHas('pets', ['user_id' => $user->id, 'species' => 'rabbit', 'name' => 'First']);
    }

    public function test_unique_index_prevents_duplicate_owners_at_database_level(): void
    {
        $user = User::factory()->create();
        $row = ['user_id' => $user->id, 'species' => 'cat', 'name' => 'First', 'level' => 1, 'xp' => 0];
        DB::table('pets')->insert($row);
        $this->expectException(UniqueConstraintViolationException::class);
        DB::table('pets')->insert([...$row, 'name' => 'Second']);
    }

    public function test_insert_race_returns_conflict_and_preserves_the_winner(): void
    {
        $user = User::factory()->create();
        // A competing insert wins after the controller's exists check but before INSERT.
        Pet::creating(function (Pet $pending) {
            DB::table('pets')->insert([
                'user_id' => $pending->user_id, 'species' => 'owl', 'name' => 'Concurrent winner',
                'level' => 1, 'xp' => 0, 'created_at' => now(), 'updated_at' => now(),
            ]);
        });
        try {
            $this->actingAs($user, 'sanctum')->postJson('/api/pet', ['species' => 'cat', 'name' => 'Losing request'])->assertStatus(409);
            $this->assertDatabaseCount('pets', 1);
            $this->assertDatabaseHas('pets', ['user_id' => $user->id, 'species' => 'owl', 'name' => 'Concurrent winner']);
        } finally {
            Pet::flushEventListeners();
        }
    }

    public function test_user_only_reads_and_renames_their_own_pet(): void
    {
        $owner = User::factory()->create();
        $other = User::factory()->create();
        $pet = $owner->pet()->create(['species' => 'owl', 'name' => 'Owner']);
        $this->actingAs($other, 'sanctum')->getJson('/api/pet')->assertExactJson(['pet' => null]);
        $this->patchJson('/api/pet', ['name' => 'Stolen', 'user_id' => $owner->id])->assertUnprocessable();
        $this->patchJson('/api/pet', ['name' => 'Stolen'])->assertNotFound();
        $this->getJson('/api/pet/'.$pet->id)->assertNotFound();
        $this->patchJson('/api/pet/'.$pet->id, ['name' => 'Stolen'])->assertNotFound();
        $this->assertSame('Owner', $pet->fresh()->name);
        $this->actingAs($other, 'sanctum')->postJson('/api/pet', ['species' => 'dog', 'name' => 'Other'])->assertCreated();
        $this->patchJson('/api/pet', ['name' => 'Renamed'])->assertOk()->assertJsonPath('pet.name', 'Renamed');
        $this->assertSame('Owner', $pet->fresh()->name);
    }

    public function test_rename_keeps_species_level_and_xp_and_accepts_boundary_names(): void
    {
        $user = User::factory()->create();
        $pet = $user->pet()->create(['species' => 'cat', 'name' => 'Mochi']);
        $pet->level = 7;
        $pet->xp = 42;
        $pet->save();
        $this->actingAs($user, 'sanctum')->patchJson('/api/pet', ['name' => str_repeat('x', 20)])->assertOk()->assertJsonPath('pet.level', 7)->assertJsonPath('pet.xp', 42)->assertJsonPath('pet.species', 'cat');
        $this->patchJson('/api/pet', ['name' => 'A'])->assertOk()->assertJsonPath('pet.name', 'A');
        foreach (['species', 'level', 'xp', 'user_id', 'id'] as $field) {
            $this->patchJson('/api/pet', ['name' => 'Bad', $field => null])->assertUnprocessable()->assertJsonValidationErrors($field);
        }
        $this->patchJson('/api/pet', ['name' => '  '])->assertUnprocessable();
        $this->patchJson('/api/pet', ['name' => str_repeat('x', 21)])->assertUnprocessable();
        $this->assertSame('A', $pet->fresh()->name);
    }

    public function test_user_deletion_cascades_only_the_owners_pet(): void
    {
        $first = User::factory()->create();
        $second = User::factory()->create();
        $first->pet()->create(['species' => 'cat', 'name' => 'First']);
        $second->pet()->create(['species' => 'fox', 'name' => 'Second']);
        $first->delete();
        $this->assertDatabaseCount('pets', 1);
        $this->assertDatabaseHas('pets', ['user_id' => $second->id, 'name' => 'Second']);
    }
}
