<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\BookingCalendar;
use App\Models\CalendarStage;
use App\Support\BookingMailService;
use App\Support\CalendarAccessService;
use App\Support\CalendarSlotService;
use App\Support\IcsGenerator;
use App\Support\PowCaptchaService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PublicBookingController extends Controller
{
    public function show(Request $request, string $slug): JsonResponse
    {
        $cal = BookingCalendar::with(['game:id,slug,status', 'mediaFiles', 'stages'])->where('slug', $slug)->first();
        if (! $cal) {
            return response()->json(['message' => 'Terminkalender nicht gefunden.'], 404);
        }

        $tz = $cal->timezone ?: 'Europe/Berlin';
        $today = now()->setTimezone($tz)->startOfDay();
        $fromRaw = (string) $request->query('from', '');
        $toRaw = (string) $request->query('to', '');

        $from = preg_match('/^\d{4}-\d{2}-\d{2}$/', $fromRaw)
            ? Carbon::createFromFormat('Y-m-d', $fromRaw, $tz)->startOfDay()
            : $today->copy();
        $to = preg_match('/^\d{4}-\d{2}-\d{2}$/', $toRaw)
            ? Carbon::createFromFormat('Y-m-d', $toRaw, $tz)->startOfDay()
            : $from->copy()->addDays(min(62, max(1, (int) $cal->max_advance_days)));

        $gameSlug = ($cal->game && $cal->game->status === 'published') ? $cal->game->slug : null;

        return response()->json([
            'calendar' => $cal->toPublicArray($gameSlug),
            'slots' => CalendarSlotService::computeSlots($cal, $from, $to),
        ]);
    }

    public function badge(Request $request, string $slug): Response
    {
        $cal = BookingCalendar::where('slug', $slug)->first();
        if (! $cal) {
            return response('Calendar not found', 404);
        }

        $isEn = $request->query('lang') === 'en';
        $label = $cal->gc_code !== '' ? $cal->gc_code : Str::limit($cal->title, 18, '…');

        if ($cal->status === 'maintenance') {
            $value = $isEn ? 'Maintenance' : 'Wartung';
            $color = '#d97706';
        } elseif ($cal->status === 'paused') {
            $value = $isEn ? 'Paused' : 'Pausiert';
            $color = '#64748b';
        } elseif (! $cal->booking_enabled) {
            $openActive = CalendarAccessService::isOpenAccessWindowActive(
                $cal->getNormalizedOpenAccess(),
                $cal->timezone ?: 'Europe/Berlin'
            );
            $value = $openActive
                ? ($isEn ? 'Open' : 'Offen')
                : ($isEn ? 'Closed' : 'Geschlossen');
            $color = $openActive ? '#059669' : '#64748b';
        } else {
            $next = CalendarSlotService::findNextAvailableSlot($cal);
            if ($next) {
                $dt = Carbon::parse($next['startAt'])->setTimezone($cal->timezone ?: 'Europe/Berlin');
                $value = $isEn
                    ? 'Next: '.$dt->format('M j, H:i')
                    : 'Frei: '.$dt->format('d.m. H:i');
                $color = '#059669';
            } else {
                $value = $isEn ? 'Fully booked' : 'Ausgebucht';
                $color = '#dc2626';
            }
        }

        $labelEsc = htmlspecialchars($label, ENT_XML1 | ENT_QUOTES, 'UTF-8');
        $valueEsc = htmlspecialchars($value, ENT_XML1 | ENT_QUOTES, 'UTF-8');
        $leftW = max(72, (int) (strlen($label) * 7.2 + 20));
        $rightW = max(92, (int) (strlen($value) * 6.8 + 20));
        $totalW = $leftW + $rightW;
        $leftCx = $leftW / 2;
        $rightCx = $leftW + $rightW / 2;

        $svg = <<<SVG
<svg xmlns="http://www.w3.org/2000/svg" width="{$totalW}" height="24" role="img" aria-label="{$labelEsc}: {$valueEsc}">
  <linearGradient id="cbGrad" x2="0" y2="100%">
    <stop offset="0" stop-color="#fff" stop-opacity=".12"/>
    <stop offset="1" stop-opacity=".12"/>
  </linearGradient>
  <clipPath id="cbClip">
    <rect width="{$totalW}" height="24" rx="5" fill="#fff"/>
  </clipPath>
  <g clip-path="url(#cbClip)">
    <rect width="{$leftW}" height="24" fill="#1e293b"/>
    <rect x="{$leftW}" width="{$rightW}" height="24" fill="{$color}"/>
    <rect width="{$totalW}" height="24" fill="url(#cbGrad)"/>
  </g>
  <g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11" font-weight="600">
    <text x="{$leftCx}" y="16">{$labelEsc}</text>
    <text x="{$rightCx}" y="16">{$valueEsc}</text>
  </g>
</svg>
SVG;

        return response($svg, 200, [
            'Content-Type' => 'image/svg+xml; charset=UTF-8',
            'Cache-Control' => 'public, max-age=300',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function store(Request $request, string $slug): JsonResponse
    {
        $cal = BookingCalendar::where('slug', $slug)->first();
        if (! $cal) {
            return response()->json(['message' => 'Terminkalender nicht gefunden.'], 404);
        }

        if (! $cal->booking_enabled) {
            return response()->json([
                'message' => 'Für diesen Cache ist aktuell keine Terminbuchung aktiv.',
            ], 422);
        }

        if ($cal->status !== 'active') {
            return response()->json([
                'message' => $cal->status === 'maintenance'
                    ? 'Dieser Kalender befindet sich aktuell in Wartung.'
                    : 'Dieser Kalender nimmt aktuell keine Buchungen an.',
            ], 422);
        }

        // Honeypot gegen einfache Bots
        if (filled($request->input('website'))) {
            return response()->json(['message' => 'Spam-Schutz ausgelöst.'], 422);
        }

        // Self-Hosted PoW-Captcha
        if (PowCaptchaService::isRequired()) {
            $captcha = $request->input('captcha');
            if (! PowCaptchaService::verifySolution(is_array($captcha) ? $captcha : null)) {
                return response()->json([
                    'message' => 'Bitte bestätige zuerst die Sicherheitsprüfung.',
                    'code' => 'captcha_invalid',
                ], 422);
            }
        }

        $data = $request->validate([
            'slotDate' => ['required', 'string', 'regex:/^\d{4}-\d{2}-\d{2}$/'],
            'slotTime' => ['required', 'string', 'regex:/^\d{2}:\d{2}$/'],
            'playerName' => ['required', 'string', 'min:2', 'max:120'],
            'playerEmail' => ['required', 'email', 'max:190'],
            'teamSize' => ['required', 'integer', 'min:1', 'max:'.max(1, (int) $cal->max_persons_per_team)],
            'note' => ['nullable', 'string', 'max:500'],
            'locale' => ['nullable', 'string', 'in:de,en'],
            'privacyAccepted' => ['accepted'],
        ], [
            'playerName.required' => 'Bitte gib deinen GC-Nickname oder Namen an.',
            'playerEmail.required' => 'Bitte gib eine gültige E-Mail-Adresse an.',
            'privacyAccepted.accepted' => 'Bitte bestätige den Datenschutzhinweis.',
        ]);

        $tz = $cal->timezone ?: 'Europe/Berlin';
        $schedule = $cal->getNormalizedSchedule();
        $dateLocal = Carbon::createFromFormat('Y-m-d', $data['slotDate'], $tz)->startOfDay();
        if (
            ! in_array((int) $dateLocal->dayOfWeek, $schedule['weekdays'], true)
            || ! in_array($data['slotTime'], $schedule['slotTimes'], true)
            || in_array($data['slotDate'], $schedule['blockedDates'], true)
        ) {
            return response()->json(['message' => 'Dieser Zeitslot ist nicht buchbar.'], 422);
        }

        $nowUtc = now()->utc();
        [$slotStartUtc, $slotEndUtc] = CalendarSlotService::parseSlotBounds($cal, $data['slotDate'], $data['slotTime']);
        $minStartUtc = $nowUtc->copy()->addHours(max(0, (int) $cal->min_lead_hours));
        $maxDayLocal = $nowUtc->copy()->setTimezone($tz)->startOfDay()->addDays(max(1, (int) $cal->max_advance_days));

        if ($slotStartUtc->lte($nowUtc) || $slotStartUtc->lt($minStartUtc) || $dateLocal->gt($maxDayLocal)) {
            return response()->json(['message' => 'Dieser Zeitslot liegt außerhalb des buchbaren Zeitraums.'], 422);
        }

        $locale = ($data['locale'] ?? 'de') === 'en' ? 'en' : 'de';

        $result = DB::transaction(static function () use ($cal, $data, $slotStartUtc, $slotEndUtc, $nowUtc, $locale) {
            $activeCount = CalendarSlotService::countActiveBookings($cal, $data['slotDate'], $data['slotTime'], $nowUtc);
            if ($activeCount >= max(1, (int) $cal->max_teams_per_slot)) {
                return null;
            }

            $requireConfirm = (bool) $cal->require_email_confirm;
            $startCode = CalendarSlotService::generateStartCode($cal);

            $booking = Booking::create([
                'id' => 'bk_'.strtolower(Str::random(12)),
                'calendar_id' => $cal->id,
                'slot_date' => $data['slotDate'],
                'slot_time' => $data['slotTime'],
                'slot_start_at' => $slotStartUtc,
                'slot_end_at' => $slotEndUtc,
                'status' => $requireConfirm ? 'pending' : 'confirmed',
                'player_name' => trim($data['playerName']),
                'player_email' => strtolower(trim($data['playerEmail'])),
                'team_size' => (int) $data['teamSize'],
                'note' => trim((string) ($data['note'] ?? '')),
                'locale' => $locale,
                'start_code' => $startCode,
                'confirm_token' => $requireConfirm ? Str::random(40) : null,
                'manage_token' => Str::random(40),
                'confirmed_at' => $requireConfirm ? null : $nowUtc,
                'expires_at' => $requireConfirm ? $nowUtc->copy()->addMinutes(max(5, (int) $cal->pending_expire_minutes)) : null,
            ]);

            return $booking;
        });

        if (! $result) {
            return response()->json([
                'message' => 'Dieser Zeitslot ist leider gerade ausgebucht worden.',
            ], 409);
        }

        try {
            if ($result->status === 'pending') {
                BookingMailService::sendConfirmationRequest($cal, $result);
            } else {
                $includeCode = $result->isStartCodeVisibleToPlayer($cal);
                BookingMailService::sendBookingConfirmed($cal, $result, $includeCode);
            }
        } catch (\Throwable) {
            // Buchung bleibt gespeichert
        }

        return response()->json([
            'booking' => $result->toPlayerArray($cal),
            'requiresEmailConfirm' => $result->status === 'pending',
        ], 201);
    }

    public function confirm(Request $request, string $slug): JsonResponse
    {
        $cal = BookingCalendar::where('slug', $slug)->first();
        if (! $cal) {
            return response()->json(['message' => 'Terminkalender nicht gefunden.'], 404);
        }

        $token = trim((string) $request->input('token', ''));
        if ($token === '') {
            return response()->json(['message' => 'Bestätigungstoken fehlt.'], 422);
        }

        $booking = Booking::where('calendar_id', $cal->id)->where('confirm_token', $token)->first();
        if (! $booking) {
            return response()->json(['message' => 'Ungültiger oder bereits verwendeter Bestätigungslink.'], 404);
        }

        if ($booking->status === 'confirmed') {
            return response()->json(['booking' => $booking->toPlayerArray($cal)]);
        }

        $nowUtc = now()->utc();
        if ($booking->status !== 'pending' || ($booking->expires_at && $booking->expires_at->lte($nowUtc))) {
            $booking->status = 'expired';
            $booking->confirm_token = null;
            $booking->save();

            return response()->json(['message' => 'Dieser Reservierungslink ist leider abgelaufen. Bitte buche erneut.'], 410);
        }

        $confirmed = DB::transaction(static function () use ($cal, $booking, $nowUtc) {
            $activeCount = CalendarSlotService::countActiveBookings($cal, $booking->slot_date, $booking->slot_time, $nowUtc, $booking->id);
            if ($activeCount >= max(1, (int) $cal->max_teams_per_slot)) {
                return false;
            }
            $booking->status = 'confirmed';
            $booking->confirmed_at = $nowUtc;
            $booking->confirm_token = null;
            $booking->expires_at = null;
            $booking->save();

            return true;
        });

        if (! $confirmed) {
            return response()->json(['message' => 'Dieser Zeitslot ist inzwischen ausgebucht.'], 409);
        }

        try {
            $includeCode = $booking->isStartCodeVisibleToPlayer($cal);
            BookingMailService::sendBookingConfirmed($cal, $booking, $includeCode);
        } catch (\Throwable) {
            // Bestätigung bleibt aktiv
        }

        return response()->json(['booking' => $booking->fresh()->toPlayerArray($cal)]);
    }

    public function manage(string $slug, string $manageToken): JsonResponse
    {
        $cal = BookingCalendar::where('slug', $slug)->first();
        if (! $cal) {
            return response()->json(['message' => 'Terminkalender nicht gefunden.'], 404);
        }

        $booking = Booking::where('calendar_id', $cal->id)->where('manage_token', $manageToken)->first();
        if (! $booking) {
            return response()->json(['message' => 'Buchung nicht gefunden.'], 404);
        }

        return response()->json(['booking' => $booking->toPlayerArray($cal)]);
    }

    public function cancel(Request $request, string $slug): JsonResponse
    {
        $cal = BookingCalendar::where('slug', $slug)->first();
        if (! $cal) {
            return response()->json(['message' => 'Terminkalender nicht gefunden.'], 404);
        }

        $token = trim((string) $request->input('manageToken', ''));
        if ($token === '') {
            return response()->json(['message' => 'Verwaltungstoken fehlt.'], 422);
        }

        $booking = Booking::where('calendar_id', $cal->id)->where('manage_token', $token)->first();
        if (! $booking) {
            return response()->json(['message' => 'Buchung nicht gefunden.'], 404);
        }

        if ($booking->status !== 'cancelled') {
            $booking->status = 'cancelled';
            $booking->cancelled_at = now()->utc();
            $booking->confirm_token = null;
            $booking->save();

            if ($booking->player_email !== '') {
                try {
                    BookingMailService::sendCancellationNotice($cal, $booking, '', false);
                } catch (\Throwable) {
                    // Stornierung bleibt aktiv
                }
            }
        }

        return response()->json(['booking' => $booking->fresh()->toPlayerArray($cal)]);
    }

    public function ics(string $slug, string $manageToken): Response
    {
        $cal = BookingCalendar::where('slug', $slug)->first();
        if (! $cal) {
            return response('Calendar not found', 404);
        }

        $booking = Booking::where('calendar_id', $cal->id)->where('manage_token', $manageToken)->first();
        if (! $booking || $booking->status !== 'confirmed') {
            return response('Booking not found', 404);
        }

        $ics = IcsGenerator::generate($cal, $booking, $booking->isStartCodeVisibleToPlayer($cal));

        return response($ics, 200, [
            'Content-Type' => 'text/calendar; charset=utf-8',
            'Content-Disposition' => 'attachment; filename="cache-termin.ics"',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function showStage(Request $request, string $slug, string $token): JsonResponse
    {
        $cal = BookingCalendar::with('mediaFiles', 'stages')->where('slug', $slug)->first();
        if (! $cal) {
            return response()->json(['message' => 'Terminkalender nicht gefunden.'], 404);
        }

        $stage = $cal->stages->firstWhere('qr_token', $token);
        if (! $stage) {
            return response()->json(['message' => 'Stage nicht gefunden.'], 404);
        }

        $accessCode = (string) ($request->header('X-Access-Code') ?: $request->query('code', ''));

        return response()->json($this->buildPublicStageResponse($cal, $stage, $accessCode));
    }

    public function lookupStageByCode(Request $request, string $slug): JsonResponse
    {
        $cal = BookingCalendar::with('mediaFiles', 'stages')->where('slug', $slug)->first();
        if (! $cal) {
            return response()->json(['message' => 'Terminkalender nicht gefunden.'], 404);
        }

        $stageCode = trim((string) $request->input('stageCode', ''));
        if ($stageCode === '') {
            return response()->json(['message' => 'Bitte gib ein Codewort oder eine Nummer ein.'], 422);
        }

        $accessCode = trim((string) ($request->input('accessCode') ?? $request->header('X-Access-Code') ?? ''));

        $stage = $cal->stages->first(static function (CalendarStage $s) use ($stageCode) {
            $expected = trim((string) $s->activation_code);
            if ($expected === '') {
                return false;
            }

            return $s->code_case_sensitive
                ? hash_equals($expected, $stageCode)
                : strcasecmp($expected, $stageCode) === 0;
        });

        if (! $stage) {
            return response()->json(['message' => 'Zu diesem Codewort wurde keine Station gefunden.'], 404);
        }

        return response()->json($this->buildPublicStageResponse($cal, $stage, $accessCode));
    }

    private function buildPublicStageResponse(
        BookingCalendar $cal,
        CalendarStage $stage,
        string $accessCode
    ): array {
        $access = CalendarAccessService::verifyStageAccess($cal, $stage, $accessCode);
        $mediaById = $cal->mediaFiles->keyBy('id');
        $bgUrl = $stage->background_media_id
            ? $mediaById->get($stage->background_media_id)?->getUrl()
            : $cal->getBackgroundMediaUrl();
        $audioUrl = $stage->audio_media_id
            ? $mediaById->get($stage->audio_media_id)?->getUrl()
            : null;

        if ($access['allowed']) {
            $stage->increment('views_count');
        }

        return $stage->toPublicArray($cal, $access['allowed'], $bgUrl, $audioUrl, $access['reason']);
    }
}
