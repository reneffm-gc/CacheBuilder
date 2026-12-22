<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\BookingCalendar;
use App\Models\User;
use App\Support\CalendarSlotService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class BookingCalendarApiTest extends TestCase
{
    use RefreshDatabase;

    private function sampleCalendarPayload(array $overrides = []): array
    {
        return array_merge([
            'title' => 'Nachtcache Eule',
            'slug' => 'nachtcache-eule',
            'gcCode' => 'GC12345',
            'description' => 'Bitte Taschenlampe mitbringen.',
            'meetingPoint' => 'N 51° 18.762 E 009° 28.782',
            'timezone' => 'Europe/Berlin',
            'status' => 'active',
            'slotDurationMinutes' => 60,
            'bufferMinutes' => 0,
            'maxTeamsPerSlot' => 1,
            'maxPersonsPerTeam' => 6,
            'minLeadHours' => 1,
            'maxAdvanceDays' => 30,
            'schedule' => [
                'weekdays' => [0, 1, 2, 3, 4, 5, 6],
                'slotTimes' => ['19:00', '21:00'],
                'blockedDates' => [],
            ],
            'startCodeMode' => 'per_booking',
            'startCodePrefix' => 'NC',
            'startCodeDelivery' => 'immediate',
            'startCodeHoursBefore' => 2,
            'requireEmailConfirm' => true,
            'pendingExpireMinutes' => 30,
            'reminderHoursBefore' => 24,
            'retentionDays' => 14,
        ], $overrides);
    }

    public function test_full_booking_flow_with_double_opt_in_ics_cancel_and_isolation(): void
    {
        Mail::fake();
        config(['cachebuilder.captcha_enabled' => false]);

        $owner = User::create([
            'name' => 'Owner',
            'email' => 'cal-owner@cachebuilder.de',
            'password' => 'secret1234',
            'is_admin' => true,
        ]);
        $other = User::create([
            'name' => 'Other',
            'email' => 'cal-other@cachebuilder.de',
            'password' => 'secret1234',
            'is_admin' => true,
        ]);
        $regularUser = User::create([
            'name' => 'RegularOwner',
            'email' => 'cal-regular@cachebuilder.de',
            'password' => 'secret1234',
        ]);

        $ownerToken = $owner->createToken('test')->plainTextToken;
        $otherToken = $other->createToken('test')->plainTextToken;
        $regularToken = $regularUser->createToken('test')->plainTextToken;

        // Normale Owner dürfen Terminkalender vorerst nicht nutzen (403)
        $this->withHeader('Authorization', "Bearer {$regularToken}")
            ->getJson('/api/calendars')
            ->assertForbidden();
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$regularToken}")
            ->postJson('/api/calendars', $this->sampleCalendarPayload())
            ->assertForbidden();
        $this->app['auth']->forgetGuards();

        $created = $this->withHeader('Authorization', "Bearer {$ownerToken}")
            ->postJson('/api/calendars', $this->sampleCalendarPayload(['fixedStartCode' => 'SECRET']))
            ->assertCreated()
            ->assertJsonPath('slug', 'nachtcache-eule');
        $calId = $created->json('id');

        // Mandantentrennung: fremder Nutzer erhält 403
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$otherToken}")
            ->getJson("/api/calendars/{$calId}/bookings")
            ->assertForbidden();

        // Öffentlicher Abruf gibt niemals fixedStartCode preis
        $this->app['auth']->forgetGuards();
        $publicRes = $this->getJson('/api/book/nachtcache-eule')->assertOk();
        $this->assertArrayNotHasKey('fixedStartCode', $publicRes->json('calendar'));

        // Honeypot blockiert Spam
        $slotDate = now()->addDays(3)->format('Y-m-d');
        $this->postJson('/api/book/nachtcache-eule', [
            'slotDate' => $slotDate,
            'slotTime' => '19:00',
            'playerName' => 'SpamBot',
            'playerEmail' => 'bot@spam.example',
            'teamSize' => 1,
            'privacyAccepted' => true,
            'website' => 'https://spam.example',
        ])->assertUnprocessable();

        // Echte Reservierung (Double-Opt-In)
        $bookRes = $this->postJson('/api/book/nachtcache-eule', [
            'slotDate' => $slotDate,
            'slotTime' => '19:00',
            'playerName' => 'Team Waldläufer',
            'playerEmail' => 'waldlaufer@example.de',
            'teamSize' => 3,
            'locale' => 'de',
            'privacyAccepted' => true,
        ])->assertCreated()
            ->assertJsonPath('requiresEmailConfirm', true)
            ->assertJsonPath('booking.status', 'pending')
            ->assertJsonPath('booking.startCode', null);

        $bookingId = $bookRes->json('booking.id');
        $manageToken = $bookRes->json('booking.manageToken');
        $booking = Booking::findOrFail($bookingId);
        $this->assertNotNull($booking->confirm_token);

        // Doppelbuchung wird mit 409 abgewiesen
        $this->postJson('/api/book/nachtcache-eule', [
            'slotDate' => $slotDate,
            'slotTime' => '19:00',
            'playerName' => 'Team Zwei',
            'playerEmail' => 'zwei@example.de',
            'teamSize' => 2,
            'privacyAccepted' => true,
        ])->assertStatus(409);

        // Bestätigen -> Startcode sichtbar + .ics herunterladbar
        $confirmRes = $this->postJson('/api/book/nachtcache-eule/confirm', [
            'token' => $booking->confirm_token,
        ])->assertOk()
            ->assertJsonPath('booking.status', 'confirmed');

        $this->assertMatchesRegularExpression('/^NC-[A-Z0-9]{4}$/', (string) $confirmRes->json('booking.startCode'));

        $icsRes = $this->get("/api/book/nachtcache-eule/ics/{$manageToken}")->assertOk();
        $this->assertStringContainsString('text/calendar', (string) $icsRes->headers->get('Content-Type'));
        $this->assertStringContainsString('BEGIN:VCALENDAR', $icsRes->getContent());

        // Spieler storniert selbst -> Slot wird wieder frei
        $this->postJson('/api/book/nachtcache-eule/cancel', [
            'manageToken' => $manageToken,
        ])->assertOk()
            ->assertJsonPath('booking.status', 'cancelled');

        $recheck = $this->getJson("/api/book/nachtcache-eule?from={$slotDate}&to={$slotDate}")->assertOk();
        $slot19 = collect($recheck->json('slots'))->firstWhere('time', '19:00');
        $this->assertTrue((bool) ($slot19['available'] ?? false));
    }

    public function test_scheduler_handles_expiry_reminders_delayed_code_and_gdpr_anonymization(): void
    {
        Mail::fake();
        config(['cachebuilder.captcha_enabled' => false]);

        $owner = User::create([
            'name' => 'SchedOwner',
            'email' => 'sched@cachebuilder.de',
            'password' => 'secret1234',
            'is_admin' => true,
        ]);
        $token = $owner->createToken('test')->plainTextToken;

        $calId = $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/calendars', $this->sampleCalendarPayload([
                'slug' => 'sched-cal',
                'requireEmailConfirm' => false,
                'startCodeDelivery' => 'before_slot',
                'startCodeHoursBefore' => 2,
                'reminderHoursBefore' => 24,
                'retentionDays' => 7,
            ]))
            ->assertCreated()
            ->json('id');

        $cal = BookingCalendar::findOrFail($calId);

        // 1. Überfällige Pending-Buchung
        Booking::create([
            'id' => 'bk_expired',
            'calendar_id' => $cal->id,
            'slot_date' => now()->addDays(2)->format('Y-m-d'),
            'slot_time' => '19:00',
            'slot_start_at' => now()->addDays(2),
            'slot_end_at' => now()->addDays(2)->addHour(),
            'status' => 'pending',
            'player_name' => 'Late',
            'player_email' => 'late@example.de',
            'team_size' => 1,
            'manage_token' => 'm_exp',
            'confirm_token' => 'c_exp',
            'expires_at' => now()->subMinutes(5),
        ]);

        // 2. Bestätigte Buchung in 1 Stunde -> Erinnerung UND verzögerter Startcode fällig
        Booking::create([
            'id' => 'bk_soon',
            'calendar_id' => $cal->id,
            'slot_date' => now()->addHour()->format('Y-m-d'),
            'slot_time' => '21:00',
            'slot_start_at' => now()->addHour(),
            'slot_end_at' => now()->addHours(2),
            'status' => 'confirmed',
            'player_name' => 'SoonTeam',
            'player_email' => 'soon@example.de',
            'team_size' => 2,
            'start_code' => 'NC-SOON',
            'manage_token' => 'm_soon',
            'confirmed_at' => now()->subDay(),
        ]);

        // 3. Alte Buchung vor 10 Tagen -> DSGVO-Anonymisierung fällig (retentionDays=7)
        Booking::create([
            'id' => 'bk_old',
            'calendar_id' => $cal->id,
            'slot_date' => now()->subDays(10)->format('Y-m-d'),
            'slot_time' => '19:00',
            'slot_start_at' => now()->subDays(10),
            'slot_end_at' => now()->subDays(10)->addHour(),
            'status' => 'confirmed',
            'player_name' => 'OldTeam',
            'player_email' => 'old@example.de',
            'note' => 'Private Notiz',
            'team_size' => 2,
            'manage_token' => 'm_old',
            'confirmed_at' => now()->subDays(12),
        ]);

        $stats = CalendarSlotService::processScheduledTasks();
        $this->assertSame(1, $stats['expired']);
        $this->assertSame(1, $stats['remindersSent']);
        $this->assertSame(1, $stats['startCodesSent']);
        $this->assertSame(1, $stats['anonymized']);

        $this->assertSame('expired', Booking::findOrFail('bk_expired')->status);
        $soon = Booking::findOrFail('bk_soon');
        $this->assertNotNull($soon->reminder_sent_at);
        $this->assertNotNull($soon->start_code_sent_at);

        $old = Booking::findOrFail('bk_old');
        $this->assertSame('', $old->player_email);
        $this->assertSame('', $old->note);
        $this->assertNotNull($old->anonymized_at);
    }

    public function test_maintenance_broadcast_and_svg_badge(): void
    {
        Mail::fake();
        config(['cachebuilder.captcha_enabled' => false]);

        $owner = User::create([
            'name' => 'BadgeOwner',
            'email' => 'badge@cachebuilder.de',
            'password' => 'secret1234',
            'is_admin' => true,
        ]);
        $token = $owner->createToken('test')->plainTextToken;

        $calId = $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/calendars', $this->sampleCalendarPayload([
                'slug' => 'badge-cal',
                'gcCode' => 'GC<BAD>',
                'requireEmailConfirm' => false,
            ]))
            ->assertCreated()
            ->json('id');

        $slotDate = now()->addDays(2)->format('Y-m-d');
        $this->postJson('/api/book/badge-cal', [
            'slotDate' => $slotDate,
            'slotTime' => '19:00',
            'playerName' => 'Team Eins',
            'playerEmail' => 'eins@example.de',
            'teamSize' => 2,
            'privacyAccepted' => true,
        ])->assertCreated();

        // SVG-Badge ist escapet & image/svg+xml
        $badge = $this->get('/api/book/badge-cal/badge.svg?lang=de')->assertOk();
        $this->assertStringContainsString('image/svg+xml', (string) $badge->headers->get('Content-Type'));
        $this->assertStringContainsString('GC&lt;BAD&gt;', $badge->getContent());
        $this->assertStringContainsString('Frei:', $badge->getContent());

        // Wartungs-Rundmail + Statuswechsel + Stornierung
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson("/api/calendars/{$calId}/maintenance-notify", [
                'message' => 'Station 3 wird repariert.',
                'setMaintenanceStatus' => true,
                'cancelUpcoming' => true,
            ])
            ->assertOk()
            ->assertJsonPath('notifiedCount', 1)
            ->assertJsonPath('cancelledCount', 1)
            ->assertJsonPath('calendar.status', 'maintenance');

        $badgeAfter = $this->get('/api/book/badge-cal/badge.svg?lang=de')->assertOk();
        $this->assertStringContainsString('Wartung', $badgeAfter->getContent());
    }

    public function test_stages_codewords_media_open_access_and_custom_email_templates(): void
    {
        Mail::fake();
        config(['cachebuilder.captcha_enabled' => false]);

        $owner = User::create([
            'name' => 'StageOwner',
            'email' => 'stage-owner@cachebuilder.de',
            'password' => 'secret1234',
            'is_admin' => true,
        ]);
        $token = $owner->createToken('test')->plainTextToken;

        $calId = $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/calendars', $this->sampleCalendarPayload([
                'slug' => 'stage-cal',
                'bookingEnabled' => false,
                'customTexts' => ['intro' => 'Willkommen!', 'rules' => 'Taschenlampe mitbringen.'],
                'emailTemplates' => [
                    'confirmed' => ['subject' => 'Custom {{cache}}', 'body' => 'Hallo {{team}}, Code: {{startcode}}'],
                ],
                'openAccess' => [
                    'enabled' => true,
                    'generalCode' => 'FREI24',
                    'startDate' => '',
                    'endDate' => '',
                    'weekdays' => [0, 1, 2, 3, 4, 5, 6],
                    'startTime' => '00:00',
                    'endTime' => '23:59',
                    'note' => 'Täglich offen',
                ],
            ]))
            ->assertCreated()
            ->json('id');

        // Booking disabled blocks reservations
        $this->postJson('/api/book/stage-cal', [
            'slotDate' => now()->addDays(2)->format('Y-m-d'),
            'slotTime' => '19:00',
            'playerName' => 'Blocked',
            'playerEmail' => 'b@example.de',
            'teamSize' => 1,
            'privacyAccepted' => true,
        ])->assertStatus(422);

        // SVG upload is blocked
        $svg = \Illuminate\Http\UploadedFile::fake()->createWithContent('bad.svg', '<svg><script/></svg>');
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$token}")
            ->post("/api/calendars/{$calId}/media", ['file' => $svg], ['Accept' => 'application/json'])
            ->assertUnprocessable();

        // Public calendar never leaks generalCode or emailTemplates
        $pub = $this->getJson('/api/book/stage-cal')->assertOk();
        $this->assertArrayNotHasKey('generalCode', $pub->json('calendar.openAccess'));
        $this->assertArrayNotHasKey('emailTemplates', $pub->json('calendar'));

        // Badge shows Open when booking disabled & openAccess active
        $badge = $this->get('/api/book/stage-cal/badge.svg?lang=de')->assertOk();
        $this->assertStringContainsString('Offen', $badge->getContent());

        // Create protected stage with codeword
        $this->app['auth']->forgetGuards();
        $stageRes = $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson("/api/calendars/{$calId}/stages", [
                'stageType' => 'waypoint',
                'title' => 'Zwischenstation 1',
                'body' => 'Geheimer Text',
                'spoilerText' => 'Spoiler-Tipp',
                'activationCode' => '4711',
                'codeCaseSensitive' => false,
                'requireAccessCode' => true,
            ])
            ->assertCreated();
        $qrToken = $stageRes->json('qrToken');

        // Without access code -> locked, no content leaked
        $locked = $this->getJson("/api/book/stage-cal/stage/{$qrToken}")->assertOk();
        $locked->assertJsonPath('locked', true)
            ->assertJsonPath('body', '')
            ->assertJsonPath('spoilerText', '');

        // Codeword lookup with generalCode in active open-access window -> unlocked + view counted
        $unlocked = $this->postJson('/api/book/stage-cal/stage-lookup', [
            'stageCode' => '4711',
            'accessCode' => 'frei24',
        ])->assertOk();
        $unlocked->assertJsonPath('locked', false)
            ->assertJsonPath('body', 'Geheimer Text')
            ->assertJsonPath('spoilerText', 'Spoiler-Tipp');

        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$token}")
            ->getJson("/api/calendars/{$calId}/stages")
            ->assertOk()
            ->assertJsonPath('stages.0.viewsCount', 1);
    }
}
