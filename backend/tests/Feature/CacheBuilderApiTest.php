<?php

namespace Tests\Feature;

use App\Models\User;
use App\Support\DynamicMailService;
use App\Support\SeoHtmlRenderer;
use App\Support\UserAgentParser;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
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
            ->assertJsonPath('meta.title', 'Waldrunde')
            ->assertJsonStructure(['ownerId']);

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

    public function test_admin_can_toggle_public_registration_and_non_admin_cannot(): void
    {
        // Admin registrieren (mail@renebretz.de)
        $adminRegister = $this->postJson('/api/auth/register', [
            'name' => 'Rene Admin',
            'email' => 'mail@renebretz.de',
            'password' => 'secret1234',
            'password_confirmation' => 'secret1234',
        ]);
        $adminRegister->assertCreated()
            ->assertJsonPath('user.isAdmin', true);
        $adminToken = $adminRegister->json('token');

        // Normaler Nutzer registrieren
        $this->app['auth']->forgetGuards();
        $userRegister = $this->postJson('/api/auth/register', [
            'name' => 'Normalo',
            'email' => 'gast@cachebuilder.de',
            'password' => 'secret1234',
            'password_confirmation' => 'secret1234',
        ]);
        $userRegister->assertCreated()
            ->assertJsonPath('user.isAdmin', false);
        $userToken = $userRegister->json('token');

        // Normaler Nutzer darf Einstellungen nicht ändern (403)
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$userToken}")
            ->putJson('/api/admin/settings', ['registrationEnabled' => false])
            ->assertForbidden();

        // Admin deaktiviert öffentliche Registrierung
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$adminToken}")
            ->putJson('/api/admin/settings', ['registrationEnabled' => false])
            ->assertOk()
            ->assertJsonPath('registrationEnabled', false);

        $this->getJson('/api/settings/public')
            ->assertOk()
            ->assertJsonPath('registrationEnabled', false);

        // Neue Registrierung wird blockiert (403)
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/auth/register', [
            'name' => 'Neu',
            'email' => 'neu@cachebuilder.de',
            'password' => 'secret1234',
            'password_confirmation' => 'secret1234',
        ])->assertForbidden();

        // Admin aktiviert öffentliche Registrierung wieder
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$adminToken}")
            ->putJson('/api/admin/settings', ['registrationEnabled' => true])
            ->assertOk()
            ->assertJsonPath('registrationEnabled', true);

        // Registrierung klappt wieder (201)
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/auth/register', [
            'name' => 'Neu',
            'email' => 'neu@cachebuilder.de',
            'password' => 'secret1234',
            'password_confirmation' => 'secret1234',
        ])->assertCreated();
    }

    public function test_anonymous_play_events_increment_owner_stats(): void
    {
        $register = $this->postJson('/api/auth/register', [
            'name' => 'StatOwner',
            'email' => 'stats@cachebuilder.de',
            'password' => 'secret1234',
            'password_confirmation' => 'secret1234',
        ]);
        $token = $register->json('token');

        // Entwurf: Ereignis muss 404 liefern
        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/games', $this->sampleGamePayload('Stat-Cache', 'draft'))
            ->assertCreated();

        $this->app['auth']->forgetGuards();
        $this->postJson('/api/play/test-cache/events', ['type' => 'start'])
            ->assertNotFound();

        // Veröffentlichen
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$token}")
            ->putJson('/api/games/game_test_001', $this->sampleGamePayload('Stat-Cache', 'published'))
            ->assertOk();

        // Anonyme Events ohne Auth-Header
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/play/test-cache/events', ['type' => 'start'])
            ->assertOk()
            ->assertJsonPath('stats.startsCount', 1)
            ->assertJsonPath('stats.completionsCount', 0);

        $this->postJson('/api/play/test-cache/events', [
            'type' => 'complete',
            'completionCode' => 'CB-TEST-99',
            'durationSeconds' => 420,
        ])
            ->assertOk()
            ->assertJsonPath('stats.startsCount', 1)
            ->assertJsonPath('stats.completionsCount', 1);

        // Owner sieht Statistik in /api/games
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$token}")
            ->getJson('/api/games')
            ->assertOk()
            ->assertJsonPath('0.stats.startsCount', 1)
            ->assertJsonPath('0.stats.completionsCount', 1);
    }

    public function test_seo_html_renderer_outputs_english_meta_tags_and_valid_json_ld(): void
    {
        $sampleHtml = '<!doctype html><html lang="de"><head>'
            .'<!-- SEO_HEAD_START --><title>DE</title><!-- SEO_HEAD_END -->'
            .'</head><body><!-- NOSCRIPT_START --><noscript>DE</noscript><!-- NOSCRIPT_END --></body></html>';

        $deOut = SeoHtmlRenderer::render($sampleHtml, 'de');
        $this->assertStringContainsString('<html lang="de">', $deOut);
        $this->assertStringContainsString('<title>DE</title>', $deOut);

        $enOut = SeoHtmlRenderer::render($sampleHtml, 'en');
        $this->assertStringContainsString('<html lang="en">', $enOut);
        $this->assertStringContainsString('<link rel="canonical" href="https://cachebuilder.de/en" />', $enOut);
        $this->assertStringContainsString('property="og:locale" content="en_US"', $enOut);
        $this->assertStringContainsString('https://cachebuilder.de/og-image-en.png', $enOut);
        $this->assertStringContainsString('Legal Notice', $enOut);

        preg_match('/<script type="application\/ld\+json">(.*?)<\/script>/s', $enOut, $matches);
        $this->assertNotEmpty($matches[1] ?? '');
        $decoded = json_decode(trim($matches[1]), true);
        $this->assertIsArray($decoded);
        $this->assertCount(2, $decoded['@graph'] ?? []);
    }

    public function test_admin_can_manage_users_roles_and_blocking(): void
    {
        // Super-Admin registrieren (mail@renebretz.de)
        $superRegister = $this->postJson('/api/auth/register', [
            'name' => 'Rene',
            'email' => 'mail@renebretz.de',
            'password' => 'secret1234',
            'password_confirmation' => 'secret1234',
        ])->assertCreated();
        $superId = $superRegister->json('user.id');
        $superToken = $superRegister->json('token');

        // Öffentliche Registrierung deaktivieren
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$superToken}")
            ->putJson('/api/admin/settings', ['registrationEnabled' => false])
            ->assertOk();

        // Manuelles Anlegen klappt trotzdem (Beta-Tester)
        $this->app['auth']->forgetGuards();
        $created = $this->withHeader('Authorization', "Bearer {$superToken}")
            ->postJson('/api/admin/users', [
                'name' => 'Beta Tester',
                'email' => 'tester@cachebuilder.de',
                'password' => 'tester1234',
                'isAdmin' => false,
            ])
            ->assertCreated()
            ->assertJsonPath('isAdmin', false)
            ->assertJsonPath('isBlocked', false);
        $testerId = $created->json('id');

        // Login als normaler Owner
        $this->app['auth']->forgetGuards();
        $testerLogin = $this->postJson('/api/auth/login', [
            'email' => 'tester@cachebuilder.de',
            'password' => 'tester1234',
        ])->assertOk();
        $testerToken = $testerLogin->json('token');

        // Normaler Owner darf nicht auf /api/admin/users zugreifen
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$testerToken}")
            ->getJson('/api/admin/users')
            ->assertForbidden();

        // Rolle auf Admin hochstufen -> Zugriff klappt nun
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$superToken}")
            ->putJson("/api/admin/users/{$testerId}", ['isAdmin' => true])
            ->assertOk()
            ->assertJsonPath('isAdmin', true);

        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$testerToken}")
            ->getJson('/api/admin/users')
            ->assertOk();

        // Selbstschutz & Super-Admin-Schutz prüfen (422)
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$superToken}")
            ->putJson("/api/admin/users/{$superId}", ['isBlocked' => true])
            ->assertUnprocessable();

        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$testerToken}")
            ->putJson("/api/admin/users/{$superId}", ['isAdmin' => false])
            ->assertUnprocessable();

        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$testerToken}")
            ->deleteJson("/api/admin/users/{$superId}")
            ->assertUnprocessable();

        // Sperren widerruft bestehendes Token sofort und blockiert Login
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$superToken}")
            ->putJson("/api/admin/users/{$testerId}", ['isBlocked' => true])
            ->assertOk()
            ->assertJsonPath('isBlocked', true);

        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$testerToken}")
            ->getJson('/api/auth/me')
            ->assertUnauthorized();

        $this->app['auth']->forgetGuards();
        $this->postJson('/api/auth/login', [
            'email' => 'tester@cachebuilder.de',
            'password' => 'tester1234',
        ])->assertForbidden();

        // Entsperren & Löschen
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$superToken}")
            ->putJson("/api/admin/users/{$testerId}", ['isBlocked' => false])
            ->assertOk()
            ->assertJsonPath('isBlocked', false);

        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$superToken}")
            ->deleteJson("/api/admin/users/{$testerId}")
            ->assertNoContent();
    }

    public function test_pow_captcha_protects_registration_against_invalid_replay_and_honeypot(): void
    {
        config(['cachebuilder.captcha_enabled' => true]);

        // Ohne Captcha -> 422
        $this->postJson('/api/auth/register', [
            'name' => 'Bot',
            'email' => 'bot@cachebuilder.de',
            'password' => 'secret1234',
            'password_confirmation' => 'secret1234',
        ])->assertUnprocessable()
            ->assertJsonPath('code', 'captcha_invalid');

        // Honeypot ausgefüllt -> 422
        $this->postJson('/api/auth/register', [
            'name' => 'Bot',
            'email' => 'bot2@cachebuilder.de',
            'password' => 'secret1234',
            'password_confirmation' => 'secret1234',
            'website' => 'https://spam.example',
        ])->assertUnprocessable();

        // Challenge holen und lösen
        $challenge = $this->getJson('/api/captcha/challenge')
            ->assertOk()
            ->json();

        $solvedNumber = null;
        for ($n = 0; $n <= (int) $challenge['maxNumber']; $n++) {
            if (hash_equals($challenge['challenge'], hash('sha256', $challenge['salt'].(string) $n))) {
                $solvedNumber = $n;
                break;
            }
        }
        $this->assertNotNull($solvedNumber);

        $solution = [...$challenge, 'number' => $solvedNumber];

        // Gültige Registrierung -> 201
        $this->postJson('/api/auth/register', [
            'name' => 'Mensch',
            'email' => 'mensch@cachebuilder.de',
            'password' => 'secret1234',
            'password_confirmation' => 'secret1234',
            'captcha' => $solution,
        ])->assertCreated();

        // Replay derselben Lösung -> 422
        $this->postJson('/api/auth/register', [
            'name' => 'Replay',
            'email' => 'replay@cachebuilder.de',
            'password' => 'secret1234',
            'password_confirmation' => 'secret1234',
            'captcha' => $solution,
        ])->assertUnprocessable()
            ->assertJsonPath('code', 'captcha_invalid');
    }

    public function test_admin_mail_settings_email_verification_and_password_reset(): void
    {
        Mail::fake();

        $adminRegister = $this->postJson('/api/auth/register', [
            'name' => 'Admin',
            'email' => 'mail@renebretz.de',
            'password' => 'secret1234',
            'password_confirmation' => 'secret1234',
        ])->assertCreated();
        $adminToken = $adminRegister->json('token');

        // Mailserver-Einstellungen speichern & Verifizierung erzwingen
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$adminToken}")
            ->putJson('/api/admin/mail-settings', [
                'mailer' => 'smtp',
                'host' => 'smtp.example.org',
                'port' => 587,
                'encryption' => 'tls',
                'username' => 'noreply@cachebuilder.de',
                'password' => 'supersecret',
                'fromAddress' => 'noreply@cachebuilder.de',
                'fromName' => 'CacheBuilder',
                'requireEmailVerification' => true,
            ])
            ->assertOk()
            ->assertJsonPath('hasPassword', true)
            ->assertJsonPath('requireEmailVerification', true);

        // Test-E-Mail senden
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$adminToken}")
            ->postJson('/api/admin/mail-settings/test', ['toEmail' => 'check@cachebuilder.de'])
            ->assertOk()
            ->assertJsonPath('ok', true);

        // Neuer Nutzer registriert sich -> muss erst bestätigen
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/auth/register', [
            'name' => 'Cacher',
            'email' => 'cacher@cachebuilder.de',
            'password' => 'secret1234',
            'password_confirmation' => 'secret1234',
            'locale' => 'de',
        ])
            ->assertCreated()
            ->assertJsonPath('requiresVerification', true);

        // Login vor Bestätigung -> 403 email_not_verified
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/auth/login', [
            'email' => 'cacher@cachebuilder.de',
            'password' => 'secret1234',
        ])->assertForbidden()
            ->assertJsonPath('code', 'email_not_verified');

        // Signierten Link bestätigen
        $user = User::where('email', 'cacher@cachebuilder.de')->firstOrFail();
        $url = DynamicMailService::buildVerificationUrl($user);
        parse_str((string) parse_url($url, PHP_URL_QUERY), $params);

        $this->postJson('/api/auth/verify-email', [
            'id' => (int) $params['id'],
            'hash' => $params['hash'],
            'expires' => (int) $params['expires'],
            'signature' => $params['signature'],
        ])->assertOk()
            ->assertJsonPath('ok', true);

        // Login klappt nun
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/auth/login', [
            'email' => 'cacher@cachebuilder.de',
            'password' => 'secret1234',
        ])->assertOk()
            ->assertJsonStructure(['token', 'user']);

        // Passwort vergessen anfordern
        $this->postJson('/api/auth/forgot-password', [
            'email' => 'cacher@cachebuilder.de',
            'locale' => 'de',
        ])->assertOk();
    }

    public function test_user_can_update_profile_password_delete_account_and_receives_5_failed_login_alert(): void
    {
        Mail::fake();

        $register = $this->postJson('/api/auth/register', [
            'name' => 'SelfUser',
            'email' => 'self@cachebuilder.de',
            'password' => 'initial123',
            'password_confirmation' => 'initial123',
        ])->assertCreated();
        $token = $register->json('token');

        // Spiel anlegen, um Kaskadenlöschung zu prüfen
        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/games', $this->sampleGamePayload('Eigenes Spiel', 'draft'))
            ->assertCreated();

        // Name ändern ohne Passwort OK
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$token}")
            ->putJson('/api/auth/profile', [
                'name' => 'NeuerName',
                'email' => 'self@cachebuilder.de',
            ])
            ->assertOk()
            ->assertJsonPath('user.name', 'NeuerName')
            ->assertJsonPath('emailChanged', false);

        // E-Mail ändern ohne Passwort -> 422
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$token}")
            ->putJson('/api/auth/profile', [
                'name' => 'NeuerName',
                'email' => 'neu@cachebuilder.de',
            ])
            ->assertUnprocessable();

        // E-Mail ändern mit Passwort -> 200
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$token}")
            ->putJson('/api/auth/profile', [
                'name' => 'NeuerName',
                'email' => 'neu@cachebuilder.de',
                'currentPassword' => 'initial123',
            ])
            ->assertOk()
            ->assertJsonPath('user.email', 'neu@cachebuilder.de')
            ->assertJsonPath('emailChanged', true);

        // Passwort ändern
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$token}")
            ->putJson('/api/auth/password', [
                'currentPassword' => 'initial123',
                'password' => 'changed456',
                'password_confirmation' => 'changed456',
            ])
            ->assertOk();

        // 5 falsche Logins in Folge -> Zähler = 5
        $this->app['auth']->forgetGuards();
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/auth/login', [
                'email' => 'neu@cachebuilder.de',
                'password' => 'wrongpass',
                'locale' => 'de',
            ])->assertUnprocessable();
        }
        $user = User::where('email', 'neu@cachebuilder.de')->firstOrFail();
        $this->assertSame(5, (int) $user->failed_login_attempts);

        // Erfolgreicher Login setzt Zähler zurück
        $this->postJson('/api/auth/login', [
            'email' => 'neu@cachebuilder.de',
            'password' => 'changed456',
        ])->assertOk();
        $this->assertSame(0, (int) $user->fresh()->failed_login_attempts);

        // Falsches Passwort beim Löschen -> 422
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$token}")
            ->deleteJson('/api/auth/account', ['currentPassword' => 'falsch'])
            ->assertUnprocessable();

        // Konto inkl. Spielen löschen -> 204
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$token}")
            ->deleteJson('/api/auth/account', ['currentPassword' => 'changed456'])
            ->assertNoContent();

        $this->assertNull(User::where('email', 'neu@cachebuilder.de')->first());
    }

    public function test_spa_route_sets_no_cookies(): void
    {
        $deResponse = $this->get('/');
        $deResponse->assertOk();
        $this->assertSame([], $deResponse->headers->getCookies());

        $enResponse = $this->get('/en');
        $enResponse->assertOk();
        $this->assertSame([], $enResponse->headers->getCookies());
    }

    public function test_owner_can_list_and_verify_completion_codes_and_respect_disable_flag(): void
    {
        $owner = User::create([
            'name' => 'Owner',
            'email' => 'owner-codes@cachebuilder.de',
            'password' => 'secret1234',
        ]);
        $other = User::create([
            'name' => 'Other',
            'email' => 'other-codes@cachebuilder.de',
            'password' => 'secret1234',
        ]);

        $ownerToken = $owner->createToken('test')->plainTextToken;
        $otherToken = $other->createToken('test')->plainTextToken;

        $payload = $this->sampleGamePayload('Code-Cache', 'published');
        $this->withHeader('Authorization', "Bearer {$ownerToken}")
            ->postJson('/api/games', $payload)
            ->assertCreated();

        $this->postJson('/api/play/test-cache/events', [
            'type' => 'complete',
            'completionCode' => 'cb-7k3m-9p',
            'durationSeconds' => 420,
        ])->assertOk();

        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$ownerToken}")
            ->getJson('/api/games/game_test_001/completions')
            ->assertOk()
            ->assertJsonCount(1, 'completions')
            ->assertJsonPath('completions.0.completionCode', 'CB-7K3M-9P');

        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$ownerToken}")
            ->getJson('/api/games/game_test_001/completions?code=cb-7k3m-9p')
            ->assertOk()
            ->assertJsonPath('verification.valid', true)
            ->assertJsonPath('verification.match.durationSeconds', 420);

        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$ownerToken}")
            ->getJson('/api/games/game_test_001/completions?code=CB-XXXX-XX')
            ->assertOk()
            ->assertJsonPath('verification.valid', false)
            ->assertJsonPath('verification.match', null);

        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$otherToken}")
            ->getJson('/api/games/game_test_001/completions')
            ->assertForbidden();

        // Deaktivieren -> neue Abschlüsse speichern keinen Code
        $payload['meta']['completionCodeEnabled'] = false;
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$ownerToken}")
            ->putJson('/api/games/game_test_001', $payload)
            ->assertOk();

        $this->postJson('/api/play/test-cache/events', [
            'type' => 'complete',
            'completionCode' => 'CB-FAKE-99',
            'durationSeconds' => 180,
        ])->assertOk();

        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$ownerToken}")
            ->getJson('/api/games/game_test_001/completions?code=CB-FAKE-99')
            ->assertOk()
            ->assertJsonPath('verification.valid', false);
    }

    public function test_analytics_records_visits_filters_bots_and_exposes_admin_summary(): void
    {
        $user = User::create([
            'name' => 'NormalUser',
            'email' => 'normal-stats@cachebuilder.de',
            'password' => 'secret1234',
        ]);
        $admin = User::create([
            'name' => 'AdminUser',
            'email' => 'admin-stats@cachebuilder.de',
            'password' => 'secret1234',
            'is_admin' => true,
        ]);

        $userToken = $user->createToken('test')->plainTextToken;
        $adminToken = $admin->createToken('test')->plainTextToken;

        // 1. Android Chrome Smartphone (2x gleicher Besuch -> 2 Aufrufe, 1 Besucher)
        $mobileUa = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';
        $this->withHeaders([
            'User-Agent' => $mobileUa,
            'Accept-Language' => 'de-DE,de;q=0.9',
        ])->postJson('/api/analytics/visit', [
            'path' => '/',
            'referrer' => 'https://www.geocaching.com/geocache/GC12345',
        ])->assertNoContent();
        $this->withHeaders([
            'User-Agent' => $mobileUa,
            'Accept-Language' => 'de-DE,de;q=0.9',
        ])->postJson('/api/analytics/visit', ['path' => '/'])->assertNoContent();

        // 2. Windows Firefox Desktop mit GeoIP-Header AT
        $desktopUa = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:128.0) Gecko/20100101 Firefox/128.0';
        $this->withHeaders([
            'User-Agent' => $desktopUa,
            'CF-IPCountry' => 'AT',
        ])->postJson('/api/analytics/visit', [
            'path' => '/play/demo',
            'referrer' => '',
        ])->assertNoContent();

        // 3. iPad Safari Tablet mit Accept-Language de-CH
        $tabletUa = 'Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
        $this->withHeaders([
            'User-Agent' => $tabletUa,
            'Accept-Language' => 'de-CH',
        ])->postJson('/api/analytics/visit', [
            'path' => '/en',
            'referrer' => 'https://www.google.de/search?q=cachebuilder',
        ])->assertNoContent();

        // 4. Bot darf nicht gezählt werden
        $this->withHeaders([
            'User-Agent' => 'Googlebot/2.1 (+http://www.google.com/bot.html)',
        ])->postJson('/api/analytics/visit', ['path' => '/'])->assertNoContent();

        // 5. Aufruf mit Admin-Opt-out-Cookie darf nicht gezählt werden
        $this->withHeaders([
            'User-Agent' => $desktopUa,
            'CF-IPCountry' => 'DE',
        ])->withUnencryptedCookie('cb_ignore_analytics', '1')
            ->postJson('/api/analytics/visit', ['path' => '/'])
            ->assertNoContent();

        // Normaler Benutzer -> 403
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$userToken}")
            ->getJson('/api/admin/analytics')
            ->assertForbidden();

        // Admin -> 200 mit korrekten Aufschlüsselungen
        $this->app['auth']->forgetGuards();
        $res = $this->withHeader('Authorization', "Bearer {$adminToken}")
            ->getJson('/api/admin/analytics?days=30')
            ->assertOk()
            ->assertJsonPath('overview.today.pageviews', 4)
            ->assertJsonPath('overview.today.visitors', 3);

        $devices = collect($res->json('breakdowns.devices'))->pluck('value')->all();
        $browsers = collect($res->json('breakdowns.browsers'))->pluck('value')->all();
        $os = collect($res->json('breakdowns.operatingSystems'))->pluck('value')->all();
        $countries = collect($res->json('breakdowns.countries'))->pluck('value')->all();
        $pages = collect($res->json('breakdowns.topPages'))->pluck('value')->all();
        $referrers = collect($res->json('breakdowns.referrers'))->pluck('value')->all();

        $this->assertEqualsCanonicalizing(['mobile', 'desktop', 'tablet'], $devices);
        $this->assertEqualsCanonicalizing(['Chrome', 'Firefox', 'Safari'], $browsers);
        $this->assertEqualsCanonicalizing(['Android', 'Windows', 'iOS'], $os);
        $this->assertEqualsCanonicalizing(['DE', 'AT', 'CH'], $countries);
        $this->assertEqualsCanonicalizing(['/', '/play/demo', '/en'], $pages);
        $this->assertEqualsCanonicalizing(['geocaching.com', 'DIRECT', 'google.de'], $referrers);
        $this->assertNull(UserAgentParser::normalizeReferrer('https://www.cachebuilder.de/abc', 'cachebuilder.de'));
    }

    public function test_beta_tester_link_allows_draft_preview_and_can_be_revoked(): void
    {
        $owner = User::create([
            'name' => 'BetaOwner',
            'email' => 'beta-owner@cachebuilder.de',
            'password' => 'secret1234',
        ]);
        $other = User::create([
            'name' => 'BetaOther',
            'email' => 'beta-other@cachebuilder.de',
            'password' => 'secret1234',
        ]);

        $ownerToken = $owner->createToken('test')->plainTextToken;
        $otherToken = $other->createToken('test')->plainTextToken;

        $this->withHeader('Authorization', "Bearer {$ownerToken}")
            ->postJson('/api/games', $this->sampleGamePayload('Beta-Entwurf', 'draft'))
            ->assertCreated();

        // Entwurf ohne Beta-Token -> 404
        $this->getJson('/api/play/test-cache')->assertNotFound();

        // Fremder Nutzer darf keinen Beta-Token erzeugen oder widerrufen
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$otherToken}")
            ->postJson('/api/games/game_test_001/beta-token')
            ->assertForbidden();
        $this->withHeader('Authorization', "Bearer {$otherToken}")
            ->deleteJson('/api/games/game_test_001/beta-token')
            ->assertForbidden();

        // Owner erzeugt Beta-Token
        $this->app['auth']->forgetGuards();
        $betaToken = $this->withHeader('Authorization', "Bearer {$ownerToken}")
            ->postJson('/api/games/game_test_001/beta-token')
            ->assertOk()
            ->json('betaToken');

        $this->assertIsString($betaToken);
        $this->assertGreaterThanOrEqual(24, strlen($betaToken));

        // Falscher Token -> 404
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/play/test-cache?beta=falscher-token')->assertNotFound();

        // Gültiger Token -> 200 mit betaPreview=true, ohne betaToken zu leaken
        $res = $this->getJson("/api/play/test-cache?beta={$betaToken}")
            ->assertOk()
            ->assertJsonPath('meta.title', 'Beta-Entwurf')
            ->assertJsonPath('betaPreview', true);
        $this->assertArrayNotHasKey('betaToken', $res->json());

        // Widerrufen -> 204, danach wieder 404
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$ownerToken}")
            ->deleteJson('/api/games/game_test_001/beta-token')
            ->assertNoContent();

        $this->app['auth']->forgetGuards();
        $this->getJson("/api/play/test-cache?beta={$betaToken}")->assertNotFound();
    }

    public function test_security_hardening_blocks_svg_oversized_game_and_brute_force_login(): void
    {
        $owner = User::create([
            'name' => 'SecOwner',
            'email' => 'sec-owner@cachebuilder.de',
            'password' => 'secret1234',
        ]);
        $token = $owner->createToken('test')->plainTextToken;

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/games', $this->sampleGamePayload('Sec-Cache', 'draft'))
            ->assertCreated();

        // 1. SVG-Upload wird blockiert (Stored-XSS-Schutz)
        $svg = UploadedFile::fake()->createWithContent(
            'xss.svg',
            '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
        );
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$token}")
            ->post('/api/games/game_test_001/media', ['file' => $svg], ['Accept' => 'application/json'])
            ->assertUnprocessable();

        // 2. Übergroßes Spiel-JSON (>2 MB) wird mit 413 abgelehnt
        $hugePayload = $this->sampleGamePayload('Huge-Cache', 'draft');
        $hugePayload['meta']['description'] = str_repeat('A', 2_200_000);
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/games', $hugePayload)
            ->assertStatus(413);

        // 3. Rate-Limiting auf Login (max. 10/min -> 11. Request = 429)
        $this->app['auth']->forgetGuards();
        for ($i = 0; $i < 10; $i++) {
            $this->postJson('/api/auth/login', [
                'email' => 'sec-owner@cachebuilder.de',
                'password' => 'wrong-password',
            ])->assertUnprocessable();
        }
        $this->postJson('/api/auth/login', [
            'email' => 'sec-owner@cachebuilder.de',
            'password' => 'wrong-password',
        ])->assertStatus(429);
    }

    public function test_sqlite_concurrency_pragmas_are_applied(): void
    {
        if (DB::getDriverName() !== 'sqlite') {
            $this->markTestSkipped('Only applies to SQLite.');
        }

        $busyTimeout = DB::selectOne('PRAGMA busy_timeout');
        $foreignKeys = DB::selectOne('PRAGMA foreign_keys');

        $this->assertSame(5000, (int) ($busyTimeout->timeout ?? 0));
        $this->assertSame(1, (int) ($foreignKeys->foreign_keys ?? 0));
    }
}
