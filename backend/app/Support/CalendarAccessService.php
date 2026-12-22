<?php

namespace App\Support;

use App\Models\Booking;
use App\Models\BookingCalendar;
use App\Models\CalendarStage;
use Carbon\Carbon;

class CalendarAccessService
{
    public static function renderTemplate(string $template, array $vars): string
    {
        $replacements = [];
        foreach ($vars as $key => $value) {
            $replacements['{{'.$key.'}}'] = (string) $value;
        }

        return strtr($template, $replacements);
    }

    public static function isOpenAccessWindowActive(
        array $openAccess,
        string $timezone = 'Europe/Berlin',
        ?Carbon $now = null
    ): bool {
        if (empty($openAccess['enabled'])) {
            return false;
        }

        $local = ($now ?? now())->copy()->setTimezone($timezone ?: 'Europe/Berlin');
        $dateStr = $local->format('Y-m-d');

        $startDate = trim((string) ($openAccess['startDate'] ?? ''));
        $endDate = trim((string) ($openAccess['endDate'] ?? ''));
        if ($startDate !== '' && $dateStr < $startDate) {
            return false;
        }
        if ($endDate !== '' && $dateStr > $endDate) {
            return false;
        }

        $weekdays = is_array($openAccess['weekdays'] ?? null) ? array_map('intval', $openAccess['weekdays']) : [];
        if (count($weekdays) > 0 && ! in_array((int) $local->dayOfWeek, $weekdays, true)) {
            return false;
        }

        $startTime = trim((string) ($openAccess['startTime'] ?? ''));
        $endTime = trim((string) ($openAccess['endTime'] ?? ''));
        $curMin = $local->hour * 60 + $local->minute;

        $startMin = self::parseMinutes($startTime);
        $endMin = self::parseMinutes($endTime);
        if ($startMin !== null && $endMin !== null) {
            if ($startMin <= $endMin) {
                return $curMin >= $startMin && $curMin <= $endMin;
            }

            // Über Mitternacht (z. B. 20:00 – 05:00)
            return $curMin >= $startMin || $curMin <= $endMin;
        }
        if ($startMin !== null) {
            return $curMin >= $startMin;
        }
        if ($endMin !== null) {
            return $curMin <= $endMin;
        }

        return true;
    }

    public static function verifyStageAccess(
        BookingCalendar $calendar,
        CalendarStage $stage,
        ?string $accessCode = null,
        ?Carbon $now = null
    ): array {
        if (! $stage->require_access_code) {
            return ['allowed' => true, 'reason' => 'ok'];
        }

        $nowUtc = ($now ?? now())->copy()->setTimezone((string) config('app.timezone', 'UTC'));
        $code = trim((string) ($accessCode ?? ''));
        $openAccess = $calendar->getNormalizedOpenAccess();
        $windowActive = self::isOpenAccessWindowActive($openAccess, $calendar->timezone ?: 'Europe/Berlin', $nowUtc);
        $generalCode = trim($openAccess['generalCode']);

        // 1. Offenes Zeitfenster ohne Code
        if ($windowActive && $generalCode === '') {
            return ['allowed' => true, 'reason' => 'ok'];
        }

        // 2. Allgemeiner Code
        if ($code !== '' && $generalCode !== '' && strcasecmp($code, $generalCode) === 0) {
            if ($windowActive) {
                return ['allowed' => true, 'reason' => 'ok'];
            }

            return ['allowed' => false, 'reason' => 'outside_window'];
        }

        // 3. Kein Code übergeben
        if ($code === '') {
            return [
                'allowed' => false,
                'reason' => ($openAccess['enabled'] && $generalCode === '' && ! $windowActive)
                    ? 'outside_window'
                    : 'access_code_required',
            ];
        }

        // 4. Buchungs-Startcode im gültigen Zeitfenster (slot_start - 2h .. slot_end + 6h)
        $hasBooking = Booking::where('calendar_id', $calendar->id)
            ->where('status', 'confirmed')
            ->whereNotNull('start_code')
            ->whereRaw('UPPER(start_code) = ?', [strtoupper($code)])
            ->where('slot_start_at', '<=', $nowUtc->copy()->addHours(2))
            ->where('slot_end_at', '>=', $nowUtc->copy()->subHours(6))
            ->exists();

        if ($hasBooking) {
            return ['allowed' => true, 'reason' => 'ok'];
        }

        return ['allowed' => false, 'reason' => 'invalid_code'];
    }

    private static function parseMinutes(string $hhmm): ?int
    {
        if (preg_match('/^(\d{1,2}):(\d{2})$/', $hhmm, $m) !== 1) {
            return null;
        }
        $h = (int) $m[1];
        $min = (int) $m[2];
        if ($h < 0 || $h > 23 || $min < 0 || $min > 59) {
            return null;
        }

        return $h * 60 + $min;
    }
}
