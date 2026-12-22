<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\BookingCalendar;
use App\Models\Game;
use App\Support\BookingMailService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class BookingCalendarController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $ownerId = $request->user()->id;
        $nowUtc = now()->utc();

        $calendars = BookingCalendar::where('owner_id', $ownerId)
            ->orderByDesc('updated_at')
            ->get()
            ->map(function (BookingCalendar $cal) use ($nowUtc) {
                $upcoming = Booking::where('calendar_id', $cal->id)
                    ->where('status', 'confirmed')
                    ->where('slot_end_at', '>', $nowUtc)
                    ->count();

                return $cal->toOwnerArray($upcoming);
            })
            ->values();

        return response()->json($calendars);
    }

    public function show(Request $request, string $id): JsonResponse
    {
        $cal = BookingCalendar::find($id);
        if (! $cal) {
            return response()->json(['message' => 'Terminkalender nicht gefunden.'], 404);
        }
        if ($cal->owner_id !== $request->user()->id) {
            return response()->json(['message' => 'Kein Zugriff auf diesen Terminkalender.'], 403);
        }

        $upcoming = Booking::where('calendar_id', $cal->id)
            ->where('status', 'confirmed')
            ->where('slot_end_at', '>', now()->utc())
            ->count();

        return response()->json($cal->toOwnerArray($upcoming));
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validateCalendar($request);
        if (! empty($data['gameId'])) {
            $ownsGame = Game::where('id', $data['gameId'])
                ->where('owner_id', $request->user()->id)
                ->exists();
            if (! $ownsGame) {
                return response()->json(['message' => 'Verknüpftes Spiel nicht gefunden oder kein Zugriff.'], 422);
            }
        }

        $id = 'cal_'.strtolower(Str::random(12));
        $baseSlug = Str::slug($data['slug'] ?? $data['title']) ?: 'termin';
        $slug = $this->makeUniqueSlug($baseSlug);

        $cal = BookingCalendar::create([
            'id' => $id,
            'owner_id' => $request->user()->id,
            'slug' => $slug,
            ...$this->mapValidatedFields($data),
        ]);

        return response()->json($cal->toOwnerArray(0), 201);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $cal = BookingCalendar::find($id);
        if (! $cal) {
            return response()->json(['message' => 'Terminkalender nicht gefunden.'], 404);
        }
        if ($cal->owner_id !== $request->user()->id) {
            return response()->json(['message' => 'Kein Zugriff auf diesen Terminkalender.'], 403);
        }

        $data = $this->validateCalendar($request);
        if (! empty($data['gameId'])) {
            $ownsGame = Game::where('id', $data['gameId'])
                ->where('owner_id', $request->user()->id)
                ->exists();
            if (! $ownsGame) {
                return response()->json(['message' => 'Verknüpftes Spiel nicht gefunden oder kein Zugriff.'], 422);
            }
        }

        $baseSlug = Str::slug($data['slug'] ?? $cal->slug) ?: 'termin';
        $slug = $this->makeUniqueSlug($baseSlug, $cal->id);

        $cal->update([
            'slug' => $slug,
            ...$this->mapValidatedFields($data),
        ]);

        $upcoming = Booking::where('calendar_id', $cal->id)
            ->where('status', 'confirmed')
            ->where('slot_end_at', '>', now()->utc())
            ->count();

        return response()->json($cal->fresh()->toOwnerArray($upcoming));
    }

    public function destroy(Request $request, string $id): JsonResponse|Response
    {
        $cal = BookingCalendar::find($id);
        if (! $cal) {
            return response()->json(['message' => 'Terminkalender nicht gefunden.'], 404);
        }
        if ($cal->owner_id !== $request->user()->id) {
            return response()->json(['message' => 'Kein Zugriff auf diesen Terminkalender.'], 403);
        }

        $cal->delete();

        return response()->noContent();
    }

    public function bookings(Request $request, string $id): JsonResponse
    {
        $cal = BookingCalendar::find($id);
        if (! $cal) {
            return response()->json(['message' => 'Terminkalender nicht gefunden.'], 404);
        }
        if ($cal->owner_id !== $request->user()->id) {
            return response()->json(['message' => 'Kein Zugriff auf diesen Terminkalender.'], 403);
        }

        $scope = (string) $request->query('scope', 'upcoming');
        $query = Booking::where('calendar_id', $cal->id);

        if ($scope === 'upcoming') {
            $query->where('slot_end_at', '>', now()->utc())
                ->whereIn('status', ['confirmed', 'pending'])
                ->orderBy('slot_start_at');
        } else {
            $query->orderByDesc('slot_start_at');
        }

        $items = $query->limit(250)->get()->map(static fn (Booking $b) => $b->toOwnerArray())->values();

        return response()->json(['bookings' => $items]);
    }

    public function cancelBooking(Request $request, string $id, string $bookingId): JsonResponse
    {
        $cal = BookingCalendar::find($id);
        if (! $cal) {
            return response()->json(['message' => 'Terminkalender nicht gefunden.'], 404);
        }
        if ($cal->owner_id !== $request->user()->id) {
            return response()->json(['message' => 'Kein Zugriff auf diesen Terminkalender.'], 403);
        }

        $booking = Booking::where('calendar_id', $cal->id)->where('id', $bookingId)->first();
        if (! $booking) {
            return response()->json(['message' => 'Buchung nicht gefunden.'], 404);
        }

        $reason = trim((string) $request->input('reason', ''));
        if ($booking->status !== 'cancelled') {
            $booking->status = 'cancelled';
            $booking->cancelled_at = now()->utc();
            $booking->confirm_token = null;
            $booking->save();

            if ($booking->player_email !== '') {
                try {
                    BookingMailService::sendCancellationNotice($cal, $booking, $reason, true);
                } catch (\Throwable) {
                    // Statusänderung bleibt gespeichert
                }
            }
        }

        return response()->json($booking->toOwnerArray());
    }

    public function maintenanceNotify(Request $request, string $id): JsonResponse
    {
        $cal = BookingCalendar::find($id);
        if (! $cal) {
            return response()->json(['message' => 'Terminkalender nicht gefunden.'], 404);
        }
        if ($cal->owner_id !== $request->user()->id) {
            return response()->json(['message' => 'Kein Zugriff auf diesen Terminkalender.'], 403);
        }

        $validated = $request->validate([
            'message' => ['required', 'string', 'min:3', 'max:2000'],
            'setMaintenanceStatus' => ['nullable', 'boolean'],
            'cancelUpcoming' => ['nullable', 'boolean'],
        ], [
            'message.required' => 'Bitte gib eine Nachricht für die betroffenen Teams ein.',
        ]);

        $message = trim($validated['message']);
        $setMaintenance = (bool) ($validated['setMaintenanceStatus'] ?? false);
        $cancelUpcoming = (bool) ($validated['cancelUpcoming'] ?? false);

        if ($setMaintenance) {
            $cal->status = 'maintenance';
            $cal->maintenance_note = $message;
            $cal->save();
        }

        $nowUtc = now()->utc();
        $targets = Booking::where('calendar_id', $cal->id)
            ->where('status', 'confirmed')
            ->where('slot_end_at', '>', $nowUtc)
            ->get();

        $notified = 0;
        $cancelled = 0;
        foreach ($targets as $booking) {
            if ($cancelUpcoming) {
                $booking->status = 'cancelled';
                $booking->cancelled_at = $nowUtc;
                $booking->confirm_token = null;
                $booking->save();
                $cancelled++;
            }

            if ($booking->player_email !== '') {
                try {
                    BookingMailService::sendMaintenanceNotice($cal, $booking, $message, $cancelUpcoming);
                    $notified++;
                } catch (\Throwable) {
                    // Weiter mit den übrigen Empfängern
                }
            }
        }

        $upcoming = Booking::where('calendar_id', $cal->id)
            ->where('status', 'confirmed')
            ->where('slot_end_at', '>', $nowUtc)
            ->count();

        return response()->json([
            'notifiedCount' => $notified,
            'cancelledCount' => $cancelled,
            'calendar' => $cal->fresh()->toOwnerArray($upcoming),
        ]);
    }

    private function validateCalendar(Request $request): array
    {
        return $request->validate([
            'title' => ['required', 'string', 'max:200'],
            'slug' => ['nullable', 'string', 'max:140'],
            'gcCode' => ['nullable', 'string', 'max:32'],
            'gameId' => ['nullable', 'string', 'max:64'],
            'description' => ['nullable', 'string', 'max:4000'],
            'meetingPoint' => ['nullable', 'string', 'max:300'],
            'timezone' => ['nullable', 'string', 'max:64'],
            'status' => ['nullable', 'string', Rule::in(['active', 'maintenance', 'paused'])],
            'maintenanceNote' => ['nullable', 'string', 'max:2000'],
            'slotDurationMinutes' => ['required', 'integer', 'min:15', 'max:720'],
            'bufferMinutes' => ['nullable', 'integer', 'min:0', 'max:240'],
            'maxTeamsPerSlot' => ['required', 'integer', 'min:1', 'max:20'],
            'maxPersonsPerTeam' => ['required', 'integer', 'min:1', 'max:30'],
            'minLeadHours' => ['nullable', 'integer', 'min:0', 'max:168'],
            'maxAdvanceDays' => ['nullable', 'integer', 'min:1', 'max:180'],
            'schedule' => ['required', 'array'],
            'schedule.weekdays' => ['required', 'array', 'min:1'],
            'schedule.weekdays.*' => ['integer', 'min:0', 'max:6'],
            'schedule.slotTimes' => ['required', 'array', 'min:1'],
            'schedule.slotTimes.*' => ['string', 'regex:/^\d{2}:\d{2}$/'],
            'schedule.blockedDates' => ['nullable', 'array'],
            'schedule.blockedDates.*' => ['string', 'regex:/^\d{4}-\d{2}-\d{2}$/'],
            'startCodeMode' => ['required', 'string', Rule::in(['none', 'fixed', 'per_booking'])],
            'fixedStartCode' => ['nullable', 'string', 'max:64'],
            'startCodePrefix' => ['nullable', 'string', 'max:16'],
            'startCodeDelivery' => ['required', 'string', Rule::in(['immediate', 'before_slot'])],
            'startCodeHoursBefore' => ['nullable', 'integer', 'min:1', 'max:72'],
            'requireEmailConfirm' => ['nullable', 'boolean'],
            'pendingExpireMinutes' => ['nullable', 'integer', 'min:5', 'max:1440'],
            'reminderHoursBefore' => ['nullable', 'integer', 'min:0', 'max:168'],
            'retentionDays' => ['nullable', 'integer', 'min:1', 'max:365'],
        ], [
            'title.required' => 'Bitte gib einen Titel für den Terminkalender an.',
            'schedule.weekdays.min' => 'Bitte wähle mindestens einen Wochentag aus.',
            'schedule.slotTimes.min' => 'Bitte lege mindestens eine Uhrzeit fest.',
        ]);
    }

    private function mapValidatedFields(array $data): array
    {
        $tz = (string) ($data['timezone'] ?? 'Europe/Berlin');
        if (! in_array($tz, timezone_identifiers_list(), true)) {
            $tz = 'Europe/Berlin';
        }

        return [
            'game_id' => ! empty($data['gameId']) ? $data['gameId'] : null,
            'title' => trim($data['title']),
            'gc_code' => strtoupper(trim((string) ($data['gcCode'] ?? ''))),
            'description' => trim((string) ($data['description'] ?? '')),
            'meeting_point' => trim((string) ($data['meetingPoint'] ?? '')),
            'timezone' => $tz,
            'status' => $data['status'] ?? 'active',
            'maintenance_note' => trim((string) ($data['maintenanceNote'] ?? '')),
            'slot_duration_minutes' => (int) $data['slotDurationMinutes'],
            'buffer_minutes' => (int) ($data['bufferMinutes'] ?? 0),
            'max_teams_per_slot' => (int) $data['maxTeamsPerSlot'],
            'max_persons_per_team' => (int) $data['maxPersonsPerTeam'],
            'min_lead_hours' => (int) ($data['minLeadHours'] ?? 2),
            'max_advance_days' => (int) ($data['maxAdvanceDays'] ?? 30),
            'schedule_json' => [
                'weekdays' => array_values(array_unique(array_map('intval', $data['schedule']['weekdays']))),
                'slotTimes' => array_values(array_unique($data['schedule']['slotTimes'])),
                'blockedDates' => array_values(array_unique($data['schedule']['blockedDates'] ?? [])),
            ],
            'start_code_mode' => $data['startCodeMode'],
            'fixed_start_code' => trim((string) ($data['fixedStartCode'] ?? '')),
            'start_code_prefix' => strtoupper(trim((string) ($data['startCodePrefix'] ?? 'CB'))) ?: 'CB',
            'start_code_delivery' => $data['startCodeDelivery'],
            'start_code_hours_before' => (int) ($data['startCodeHoursBefore'] ?? 2),
            'require_email_confirm' => (bool) ($data['requireEmailConfirm'] ?? true),
            'pending_expire_minutes' => (int) ($data['pendingExpireMinutes'] ?? 30),
            'reminder_hours_before' => (int) ($data['reminderHoursBefore'] ?? 24),
            'retention_days' => (int) ($data['retentionDays'] ?? 30),
        ];
    }

    private function makeUniqueSlug(string $baseSlug, ?string $ignoreId = null): string
    {
        $slug = Str::limit($baseSlug, 128, '');
        $exists = BookingCalendar::where('slug', $slug)
            ->when($ignoreId, static fn ($q) => $q->where('id', '!=', $ignoreId))
            ->exists();
        if (! $exists) {
            return $slug;
        }

        for ($i = 0; $i < 10; $i++) {
            $candidate = Str::limit($slug, 120, '').'-'.strtolower(Str::random(5));
            $taken = BookingCalendar::where('slug', $candidate)
                ->when($ignoreId, static fn ($q) => $q->where('id', '!=', $ignoreId))
                ->exists();
            if (! $taken) {
                return $candidate;
            }
        }

        return Str::limit($slug, 115, '').'-'.time();
    }
}
