<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\PetAccessoryCatalog;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class PetAccessoryShopTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        if (config('database.default') !== 'sqlite' || config('database.connections.sqlite.database') !== ':memory:') {
            throw new \LogicException('Pet accessory tests require isolated in-memory SQLite.');
        }
        $this->artisan('migrate', ['--no-interaction' => true])->assertExitCode(0);
    }

    private function loginWithPet(int $coins = 0): User
    {
        $user = User::factory()->create(['coins' => $coins]);
        $user->pet()->create(['species' => 'dragon', 'name' => 'Atlas']);
        $this->actingAs($user, 'sanctum');

        return $user;
    }

    public function test_all_accessory_shop_endpoints_require_authentication(): void
    {
        $this->getJson('/api/pet/accessories')->assertUnauthorized();
        $this->postJson('/api/pet/accessories/purchase', ['accessory_id' => 'cozy_beanie'])->assertUnauthorized();
        $this->postJson('/api/pet/accessories/equip', ['accessory_id' => 'cozy_beanie'])->assertUnauthorized();
        $this->postJson('/api/pet/accessories/unequip', ['category' => 'headwear'])->assertUnauthorized();
        $this->putJson('/api/pet/accessories/equipped', ['equipped' => []])->assertUnauthorized();
    }

    public function test_catalog_exposes_all_six_categories_and_rarities(): void
    {
        $this->loginWithPet(100);

        $response = $this->getJson('/api/pet/accessories')->assertOk();
        $response->assertJsonPath('data.coins', 100);
        $response->assertJsonCount(6, 'data.categories');
        $response->assertJsonCount(count(PetAccessoryCatalog::definitions()), 'data.accessories');

        $categories = collect($response->json('data.categories'))->pluck('id')->all();
        $this->assertSame(['headwear', 'hair', 'face', 'neck', 'back', 'effect'], $categories);
    }

    public function test_purchase_requires_pet_and_sufficient_coins_and_prevents_duplicates_or_tampering(): void
    {
        $noPetUser = User::factory()->create(['coins' => 500]);
        $this->actingAs($noPetUser, 'sanctum')
            ->postJson('/api/pet/accessories/purchase', ['accessory_id' => 'cozy_beanie'])
            ->assertNotFound();

        $user = $this->loginWithPet(50);

        // Reject client-supplied price or coin tampering
        $this->postJson('/api/pet/accessories/purchase', ['accessory_id' => 'cozy_beanie', 'price' => 0])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('price');
        $this->postJson('/api/pet/accessories/purchase', ['accessory_id' => 'cozy_beanie', 'coins' => 9999])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('coins');

        // Reject insufficient coins (wizard_hat costs 120)
        $this->postJson('/api/pet/accessories/purchase', ['accessory_id' => 'wizard_hat'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('coins');
        $this->assertSame(50, (int) $user->fresh()->coins);

        // Successful atomic purchase (cozy_beanie costs 30)
        $this->postJson('/api/pet/accessories/purchase', ['accessory_id' => 'cozy_beanie'])
            ->assertOk()
            ->assertJsonPath('data.coins', 20);

        $this->assertSame(20, (int) $user->fresh()->coins);
        $this->assertDatabaseHas('user_pet_accessories', [
            'user_id' => $user->id,
            'accessory_id' => 'cozy_beanie',
            'purchased_price' => 30,
        ]);

        // Prevent duplicate purchase
        $this->postJson('/api/pet/accessories/purchase', ['accessory_id' => 'cozy_beanie'])
            ->assertStatus(409);
        $this->assertSame(20, (int) $user->fresh()->coins);
        $this->assertSame(1, DB::table('user_pet_accessories')->where('user_id', $user->id)->count());
    }

    public function test_user_can_equip_multiple_compatible_slots_unequip_and_sync_outfits(): void
    {
        $user = $this->loginWithPet(400);

        // Cannot equip unowned item
        $this->postJson('/api/pet/accessories/equip', ['accessory_id' => 'cozy_beanie'])
            ->assertForbidden();

        // Buy items across 4 different categories
        foreach (['cozy_beanie', 'round_glasses', 'striped_scarf', 'fairy_wings', 'golden_sparkles'] as $id) {
            $this->postJson('/api/pet/accessories/purchase', ['accessory_id' => $id])->assertOk();
        }

        // Equip multiple accessories simultaneously
        $this->postJson('/api/pet/accessories/equip', ['accessory_id' => 'cozy_beanie'])->assertOk();
        $this->postJson('/api/pet/accessories/equip', ['accessory_id' => 'round_glasses'])->assertOk();
        $this->postJson('/api/pet/accessories/equip', ['accessory_id' => 'fairy_wings'])->assertOk();

        $petResp = $this->getJson('/api/pet')->assertOk();
        $petResp->assertJsonCount(3, 'pet.equipped_accessories');
        // Back accessory has layer_order -1 so it appears first in layer order
        $petResp->assertJsonPath('pet.equipped_accessories.0.id', 'fairy_wings');

        // Unequip one slot
        $this->postJson('/api/pet/accessories/unequip', ['category' => 'face'])
            ->assertOk()
            ->assertJsonPath('data.equipped.face', null);

        // Sync a full combination atomically
        $this->putJson('/api/pet/accessories/equipped', [
            'equipped' => [
                'headwear' => 'cozy_beanie',
                'hair' => null,
                'face' => 'round_glasses',
                'neck' => 'striped_scarf',
                'back' => 'fairy_wings',
                'effect' => 'golden_sparkles',
            ],
        ])
            ->assertOk()
            ->assertJsonCount(5, 'data.equipped_items');

        $this->getJson('/api/pet')->assertOk()->assertJsonCount(5, 'pet.equipped_accessories');
    }
}
