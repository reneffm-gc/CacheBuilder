<?php

namespace App\Support;

use App\Models\Booking;
use App\Models\BookingCalendar;

class IcsGenerator
{
    public static function escapeText(string $value): string
    {
        $value = str_replace("\r\n", "\n", $value);
        $value = str_replace("\r", "\n", $value);
        $value = str_replace('\\', '\\\\', $value);
        $value = str_replace(';', '\\;', $value);
        $value = str_replace(',', '\\,', $value);

        return str_replace("\n", '\\n', $value);
    }

    public static function generate(
        BookingCalendar $calendar,
        Booking $booking,
        bool $includeStartCode = false
    ): string {
        $startUtc = $booking->slot_start_at?->copy()->utc()->format('Ymd\THis\Z') ?? gmdate('Ymd\THis\Z');
        $endUtc = $booking->slot_end_at?->copy()->utc()->format('Ymd\THis\Z') ?? $startUtc;
        $stampUtc = gmdate('Ymd\THis\Z');

        $isEn = $booking->locale === 'en';
        $prefix = $calendar->gc_code !== '' ? "{$calendar->gc_code} – " : '';
        $summary = $prefix.$calendar->title;

        $descLines = [];
        $descLines[] = $isEn
            ? "Booking for: {$booking->player_name} ({$booking->team_size})"
            : "Buchung für: {$booking->player_name} ({$booking->team_size})";

        if ($includeStartCode && $booking->start_code) {
            $descLines[] = ($isEn ? 'Start code: ' : 'Startcode: ').$booking->start_code;
        }

        if ($calendar->description !== '') {
            $descLines[] = '';
            $descLines[] = $calendar->description;
        }

        $baseUrl = rtrim((string) config('app.url', 'https://cachebuilder.de'), '/');
        $manageUrl = "{$baseUrl}/book/{$calendar->slug}?cancel={$booking->manage_token}";
        $descLines[] = '';
        $descLines[] = ($isEn ? 'Manage / Cancel: ' : 'Verwalten / Stornieren: ').$manageUrl;

        $uid = "{$booking->id}@cachebuilder.de";

        $lines = [
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            'PRODID:-//CacheBuilder//Cache Calendar//DE',
            'CALSCALE:GREGORIAN',
            'METHOD:PUBLISH',
            'BEGIN:VEVENT',
            'UID:'.$uid,
            'DTSTAMP:'.$stampUtc,
            'DTSTART:'.$startUtc,
            'DTEND:'.$endUtc,
            'SUMMARY:'.self::escapeText($summary),
            'DESCRIPTION:'.self::escapeText(implode("\n", $descLines)),
        ];

        if ($calendar->meeting_point !== '') {
            $lines[] = 'LOCATION:'.self::escapeText($calendar->meeting_point);
        }

        $lines[] = 'STATUS:CONFIRMED';
        $lines[] = 'END:VEVENT';
        $lines[] = 'END:VCALENDAR';

        return implode("\r\n", $lines)."\r\n";
    }
}
