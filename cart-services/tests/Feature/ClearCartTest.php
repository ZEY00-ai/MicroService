<?php

namespace Tests\Feature;

use App\Models\CartItem;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ClearCartTest extends TestCase
{
    use RefreshDatabase;

    public function test_it_clears_only_the_requested_users_cart(): void
    {
        CartItem::create(['user_id' => 1, 'product_id' => 10, 'quantity' => 2]);
        CartItem::create(['user_id' => 1, 'product_id' => 11, 'quantity' => 1]);
        CartItem::create(['user_id' => 2, 'product_id' => 10, 'quantity' => 1]);

        $this->deleteJson('/carts/1')
            ->assertOk()
            ->assertJson(['message' => 'keranjang berhasil dikosongkan']);

        $this->assertDatabaseMissing('cart_items', ['user_id' => 1]);
        $this->assertDatabaseHas('cart_items', ['user_id' => 2, 'product_id' => 10]);
    }

    public function test_clearing_an_empty_cart_succeeds(): void
    {
        $this->deleteJson('/carts/1')
            ->assertOk()
            ->assertJson(['message' => 'keranjang berhasil dikosongkan']);
    }
}
