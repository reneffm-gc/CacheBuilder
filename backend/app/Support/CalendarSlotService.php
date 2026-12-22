<?php

namespace App\Support;

use App\Models\Booking;
use App\Models\BookingCalendar;
use Carbon\Carbon;

class CalendarSlotService
{
    private const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

    public static function generateStartCode(BookingCalendar $calendar): ?string
    {
        if ($calendar->start_code_mode === 'none') {
            return null;
        }

        if ($calendar->start_code_mode === 'fixed') {
            $fixed = trim((string) $calendar->fixed_start_code);

            return $fixed !== '' ? $fixed : null;
        }

        $prefix = strtoupper(preg_replace('/[^A-Z0-9]/i', '', (string) $calendar->start_code_prefix) ?: 'CB');
        $suffix = '';
        $max = strlen(self::CODE_ALPHABET) - 1;
        for ($i = 0; $i < 4; $i++) {
            $suffix .= self::CODE_ALPHABET[random_int(0, $max)];
        }

        return "{$prefix}-{$suffix}";
    }

    public static function parseSlotBounds(
        BookingCalendar $calendar,
        string $slotDate,
        string $slotTime
    ): array {
        $tz = $calendar->timezone ?: 'Europe/Berlin';
        $appTz = (string) config('app.timezone', 'UTC');
        $startLocal = Carbon::createFromFormat('Y-m-d H:i', "{$slotDate} {$slotTime}", $tz);
        $endLocal = $startLocal->copy()->addMinutes(max(15, (int) $calendar->slot_duration_minutes));

        return [
            $startLocal->copy()->setTimezone($appTz),
            $endLocal->copy()->setTimezone($appTz),
        ];
    }

    public static function countActiveBookings(
        BookingCalendar $calendar,
        string $slotDate,
        string $slotTime,
        ?Carbon $now = null,
        ?string $ignoreBookingId = null
    ): int {
        $nowUtc = ($now ?? now())->copy()->setTimezone((string) config('app.timezone', 'UTC'));

        return Booking::where('calendar_id', $calendar->id)
            ->where('slot_date', $slotDate)
            ->where('slot_time', $slotTime)
            ->when($ignoreBookingId, static fn ($q) => $q->where('id', '!=', $ignoreBookingId))
            ->where(static function ($q) use ($nowUtc) {
                $q->where('status', 'confirmed')
                    ->orWhere(static function ($pq) use ($nowUtc) {
                        $pq->where('status', 'pending')
                            ->where('expires_at', '>', $nowUtc);
                    });
            })
            ->count();
    }

    public static function computeSlots(
        BookingCalendar $calendar,
        Carbon $fromDate,
        Carbon $toDate,
        ?Carbon $now = null
    ): array {
        $tz = $calendar->timezone ?: 'Europe/Berlin';
        $nowUtc = ($now ?? now())->copy()->setTimezone((string) config('app.timezone', 'UTC'));
        $schedule = $calendar->getNormalizedSchedule();
        $weekdays = $schedule['weekdays'];
        $slotTimes = $schedule['slotTimes'];
        $blockedSet = array_flip($schedule['blockedDates']);

        $start = $fromDate->copy()->setTimezone($tz)->startOfDay();
        $end = $toDate->copy()->setTimezone($tz)->startOfDay();
        if ($start->diffInDays($end) > 62) {
            $end = $start->copy()->addDays(62);
        }

        $minStartUtc = $nowUtc->copy()->addHours(max(0, (int) $calendar->min_lead_hours));
        $maxDayLocal = $nowUtc->copy()->setTimezone($tz)->startOfDay()->addDays(max(1, (int) $calendar->max_advance_days));

        $counts = [];
        $activeBookings = Booking::where('calendar_id', $calendar->id)
            ->whereBetween('slot_date', [$start->format('Y-m-d'), $end->format('Y-m-d')])
            ->where(static function ($q) use ($nowUtc) {
                $q->where('status', 'confirmed')
                    ->orWhere(static function ($pq) use ($nowUtc) {
                        $pq->where('status', 'pending')
                            ->where('expires_at', '>', $nowUtc);
                    });
            })
            ->get(['slot_date', 'slot_time']);

        foreach ($activeBookings as $b) {
            $key = "{$b->slot_date}|{$b->slot_time}";
            $counts[$key] = ($counts[$key] ?? 0) + 1;
        }

        $slots = [];
        $cursor = $start->copy();
        while ($cursor->lte($end)) {
            $dateStr = $cursor->format('Y-m-d');
            if (! in_array((int) $cursor->dayOfWeek, $weekdays, true)) {
                $cursor->addDay();
                continue;
            }

            $isBlocked = isset($blockedSet[$dateStr]);
            $isBeyondHorizon = $cursor->gt($maxDayLocal);

            foreach ($slotTimes as $timeStr) {
                [$slotStartUtc, $slotEndUtc] = self::parseSlotBounds($calendar, $dateStr, $timeStr);
                $bookedCount = $counts["{$dateStr}|{$timeStr}"] ?? 0;
                $maxTeams = max(1, (int) $calendar->max_teams_per_slot);

                $reason = 'ok';
                if ($calendar->status === 'maintenance') {
                    $reason = 'maintenance';
                } elseif ($calendar->status === 'paused') {
                    $reason = 'paused';
                } elseif ($isBlocked) {
                    $reason = 'blocked';
                } elseif ($slotStartUtc->lte($nowUtc)) {
                    $reason = 'past';
                } elseif ($slotStartUtc->lt($minStartUtc)) {
                    $reason = 'lead_time';
                } elseif ($isBeyondHorizon) {
                    $reason = 'beyond_horizon';
                } elseif ($bookedCount >= $maxTeams) {
                    $reason = 'full';
                }

                $slots[] = [
                    'date' => $dateStr,
                    'time' => $timeStr,
                    'startAt' => $slotStartUtc->toIso8601String(),
                    'endAt' => $slotEndUtc->toIso8601String(),
                    'bookedCount' => $bookedCount,
                    'maxTeams' => $maxTeams,
                    'available' => $reason === 'ok',
                    'reason' => $reason,
                ];
            }

            $cursor->addDay();
        }

        return $slots;
    }

    public static function findNextAvailableSlot(
        BookingCalendar $calendar,
        ?Carbon $now = null
    ): ?array {
        if ($calendar->status !== 'active') {
            return null;
        }

        $tz = $calendar->timezone ?: 'Europe/Berlin';
        $nowUtc = ($now ?? now())->copy()->setTimezone((string) config('app.timezone', 'UTC'));
        $from = $nowUtc->copy()->setTimezone($tz)->startOfDay();
        $to = $from->copy()->addDays(min(62, max(1, (int) $calendar->max_advance_days)));

        foreach (self::computeSlots($calendar, $from, $to, $nowUtc) as $slot) {
            if ($slot['available']) {
                return $slot;
            }
        }

        return null;
    }

    public static function processScheduledTasks(?Carbon $now = null): array
    {
        $nowUtc = ($now ?? now())->copy()->setTimezone((string) config('app.timezone', 'UTC'));
        $stats = [
            'expired' => 0,
            'remindersSent' => 0,
            'startCodesSent' => 0,
            'anonymized' => 0,
        ];

        // 1. Überfällige unbestätigte Buchungen freigeben
        $stats['expired'] = Booking::where('status', 'pending')
            ->whereNotNull('expires_at')
            ->where('expires_at', '<=', $nowUtc)
            ->update([
                'status' => 'expired',
                'confirm_token' => null,
            ]);

        // 2. Fällige Erinnerungs-Mails & ggf. kombinierter Startcode-Versand
        $reminderCandidates = Booking::with('calendar')
            ->where('status', 'confirmed')
            ->whereNull('reminder_sent_at')
            ->whereNull('anonymized_at')
            ->where('player_email', '!=', '')
            ->where('slot_start_at', '>', $nowUtc)
            ->get();

        foreach ($reminderCandidates as $booking) {
            $cal = $booking->calendar;
            if (! $cal || $cal->reminder_hours_before <= 0) {
                continue;
            }
            $sendAt = $booking->slot_start_at->copy()->subHours((int) $cal->reminder_hours_before);
            if ($sendAt->gt($nowUtc)) {
                continue;
            }

            $includeCode = false;
            if ($booking->start_code && $cal->start_code_delivery === 'immediate') {
                $includeCode = true;
            } elseif (
                $booking->start_code
                && $cal->start_code_delivery === 'before_slot'
                && $booking->start_code_sent_at === null
                && $booking->slot_start_at->copy()->subHours((int) $cal->start_code_hours_before)->lte($nowUtc)
            ) {
                $includeCode = true;
            }

            try {
                BookingMailService::sendReminder($cal, $booking, $includeCode);
                $booking->reminder_sent_at = $nowUtc;
                if ($includeCode && $cal->start_code_delivery === 'before_slot' && $booking->start_code_sent_at === null) {
                    $booking->start_code_sent_at = $nowUtc;
                    $stats['startCodesSent']++;
                }
                $booking->save();
                $stats['remindersSent']++;
            } catch (\Throwable) {
                // Beim nächsten Lauf erneut versuchen
            }
        }

        // 3. Verzögerte Startcode-Mails (wenn nicht bereits mit Erinnerung versendet)
        $codeCandidates = Booking::with('calendar')
            ->where('status', 'confirmed')
            ->whereNotNull('start_code')
            ->whereNull('start_code_sent_at')
            ->whereNull('anonymized_at')
            ->where('player_email', '!=', '')
            ->where('slot_start_at', '>', $nowUtc)
            ->get();

        foreach ($codeCandidates as $booking) {
            $cal = $booking->calendar;
            if (! $cal || $cal->start_code_delivery !== 'before_slot') {
                continue;
            }
            $sendAt = $booking->slot_start_at->copy()->subHours((int) $cal->start_code_hours_before);
            if ($sendAt->gt($nowUtc)) {
                continue;
            }

            try {
                BookingMailService::sendDelayedStartCode($cal, $booking);
                $booking->start_code_sent_at = $nowUtc;
                $booking->save();
                $stats['startCodesSent']++;
            } catch (\Throwable) {
                // Beim nächsten Lauf erneut versuchen
            }
        }

        // 4. DSGVO-Auto-Anonymisierung abgelaufener Buchungen
        $anonCandidates = Booking::with('calendar')
            ->whereNull('anonymized_at')
            ->where('slot_end_at', '<=', $nowUtc)
            ->get();

        foreach ($anonCandidates as $booking) {
            $cal = $booking->calendar;
            $retentionDays = $cal ? max(1, (int) $cal->retention_days) : 30;
            $cutoff = $nowUtc->copy()->subDays($retentionDays);
            if ($booking->slot_end_at->gt($cutoff)) {
                continue;
            }

            $booking->player_email = '';
            $booking->note = '';
            $booking->confirm_token = null;
            $booking->anonymized_at = $nowUtc;
            $booking->save();
            $stats['anonymized']++;
        }

        return $stats;
    }
}
