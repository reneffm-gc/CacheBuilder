<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CacheBuilderApiTest extends TestCase
{
    use RefreshDatabase;

    private function sampleGamePayload(string $title = 'Test-Cache', string $status = 'draft'): array
    {
        return [
            'id' => 'game_test_001',
            'slug' => 'test-cache',
            'status' => $status,
            'schemaVersion' => 1,
            'meta' => [
                'title' => $title,
                'description' => 'Beschreibung',
                'author' => 'Owner',
                'difficulty' => 2,
                'terrain' => 2,
                'startLocation' => ['lat' => 51.3127, 'lng' => 9.4797],
                'playAnywhere' => false,
                'createdAt' => now()->toIso8601String(),
                'updatedAt' => now()->toIso8601String(),
            ],
            'zones' => [],
            'items' => [],
            'characters' => [],
            'tasks' => [],
            'inputs' => [],
            'qrCodes' => [],
            'timers' => [],
            'variables' => [],
            'media' => [],
            'rules' => [],
        ];
    }

    public function test_owner_can_register_login_and_manage_games(): void
    {
        // Selbstregistrierung
        $register = $this->postJson('/api/auth/register', [
            'name' => 'Rene',
            'email' => 'rene@cachebuilder.de',
            'password' => 'secret1234',
            'password_confirmation' => 'secret1234',
        ]);

        $register->assertCreated()
            ->assertJsonStructure(['user' => ['id', 'name', 'email'], 'token']);

        $token = $register->json('token');

        // /me mit Bearer-Token
        $this->withHeader('Authorization', "Bearer {$token}")
            ->getJson('/api/auth/me')
            ->assertOk()
            ->assertJsonPath('user.email', 'rene@cachebuilder.de');

        // Entwurf erstellen -> öffentlich noch 404
        $create = $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/games', $this->sampleGamePayload('Waldrunde', 'draft'));

        $create->assertCreated()
            ->assertJsonPath('status', 'draft')
            ->assertJsonPath('slug', 'test-cache');

        $this->getJson('/api/play/test-cache')->assertNotFound();

        // Veröffentlichen -> öffentlich ohne Auth abrufbar!
        $this->withHeader('Authorization', "Bearer {$token}")
            ->putJson('/api/games/game_test_001', $this->sampleGamePayload('Waldrunde', 'published'))
            ->assertOk()
            ->assertJsonPath('status', 'published');

        $this->app['auth']->forgetGuards();

        $this->getJson('/api/play/test-cache')
            ->assertOk()
            ->assertJsonPath('meta.title', 'Waldrunde');

        // Zweiter Nutzer darf fremdes Spiel weder lesen noch löschen (403)
        $this->app['auth']->forgetGuards();
        $otherRegister = $this->postJson('/api/auth/register', [
            'name' => 'Gast',
            'email' => 'gast@cachebuilder.de',
            'password' => 'other12345',
            'password_confirmation' => 'other12345',
        ]);
        $otherToken = $otherRegister->json('token');

        $this->withHeader('Authorization', "Bearer {$otherToken}")
            ->getJson('/api/games/game_test_001')
            ->assertForbidden();

        $this->withHeader('Authorization', "Bearer {$otherToken}")
            ->deleteJson('/api/games/game_test_001')
            ->assertForbidden();

        // Owner darf löschen
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$token}")
            ->deleteJson('/api/games/game_test_001')
            ->assertNoContent();

        $this->getJson('/api/play/test-cache')->assertNotFound();
    }

    public function test_login_with_wrong_password_fails(): void
    {
        $this->postJson('/api/auth/register', [
            'name' => 'Rene',
            'email' => 'rene@cachebuilder.de',
            'password' => 'secret1234',
            'password_confirmation' => 'secret1234',
        ])->assertCreated();

        $this->postJson('/api/auth/login', [
            'email' => 'rene@cachebuilder.de',
            'password' => 'falsch',
        ])->assertUnprocessable();
    }
}
