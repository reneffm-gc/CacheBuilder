<?php

namespace App\Support;

use App\Models\Booking;
use App\Models\BookingCalendar;
use Illuminate\Support\Facades\Mail;

class BookingMailService
{
    private static function baseUrl(): string
    {
        return rtrim((string) config('app.url', 'https://cachebuilder.de'), '/');
    }

    private static function formatSlot(BookingCalendar $calendar, Booking $booking): string
    {
        $start = $booking->slot_start_at?->copy()->setTimezone($calendar->timezone ?: 'Europe/Berlin');
        if ($start) {
            return $booking->locale === 'en'
                ? $start->format('Y-m-d H:i')." ({$calendar->timezone})"
                : $start->format('d.m.Y H:i').' Uhr';
        }

        return "{$booking->slot_date} {$booking->slot_time}";
    }

    private static function templateVars(
        BookingCalendar $calendar,
        Booking $booking,
        array $extra = []
    ): array {
        $start = $booking->slot_start_at?->copy()->setTimezone($calendar->timezone ?: 'Europe/Berlin');
        $dateFormatted = $start
            ? ($booking->locale === 'en' ? $start->format('Y-m-d') : $start->format('d.m.Y'))
            : $booking->slot_date;
        $timeFormatted = $start ? $start->format('H:i') : $booking->slot_time;

        return array_merge([
            'team' => $booking->player_name,
            'team_size' => (string) $booking->team_size,
            'datum' => $dateFormatted,
            'uhrzeit' => $timeFormatted,
            'termin' => self::formatSlot($calendar, $booking),
            'startcode' => '',
            'treffpunkt' => $calendar->meeting_point,
            'cache' => $calendar->title,
            'gc_code' => $calendar->gc_code,
            'bestaetigen_link' => '',
            'storno_link' => self::baseUrl()."/book/{$calendar->slug}?cancel=".urlencode($booking->manage_token),
            'stages_link' => self::baseUrl()."/book/{$calendar->slug}/stages",
            'grund' => '',
        ], $extra);
    }

    private static function applyCustomTemplate(
        BookingCalendar $calendar,
        string $key,
        string $defaultSubject,
        string $defaultBody,
        array $vars
    ): array {
        $templates = $calendar->getNormalizedEmailTemplates();
        $custom = $templates[$key] ?? ['subject' => '', 'body' => ''];

        $subject = $custom['subject'] !== ''
            ? CalendarAccessService::renderTemplate($custom['subject'], $vars)
            : $defaultSubject;
        $body = $custom['body'] !== ''
            ? CalendarAccessService::renderTemplate($custom['body'], $vars)
            : $defaultBody;

        return [$subject, $body];
    }

    private static function sendMail(
        string $to,
        string $subject,
        string $body,
        ?string $icsContent = null
    ): void {
        if ($to === '') {
            return;
        }

        if (! app()->environment('testing')) {
            DynamicMailService::applyRuntimeConfig();
        }

        Mail::raw($body, static function ($message) use ($to, $subject, $icsContent) {
            $message->to($to)->subject($subject);
            if ($icsContent !== null && $icsContent !== '') {
                $message->attachData($icsContent, 'cache-termin.ics', [
                    'mime' => 'text/calendar; charset=utf-8',
                ]);
            }
        });
    }

    public static function sendConfirmationRequest(BookingCalendar $calendar, Booking $booking): void
    {
        $isEn = $booking->locale === 'en';
        $slot = self::formatSlot($calendar, $booking);
        $gc = $calendar->gc_code !== '' ? " ({$calendar->gc_code})" : '';
        $confirmUrl = self::baseUrl()."/book/{$calendar->slug}?confirm=".urlencode((string) $booking->confirm_token);
        $minutes = (int) $calendar->pending_expire_minutes;

        if ($isEn) {
            $defaultSubject = "CacheBuilder – Please confirm your booking: {$calendar->title}";
            $defaultBody = "Hello {$booking->player_name},\n\n"
                ."Thank you for booking a slot for \"{$calendar->title}\"{$gc}.\n"
                ."Date & time: {$slot}\n"
                ."Team size: {$booking->team_size}\n\n"
                ."Please confirm your booking within {$minutes} minutes using this link:\n"
                ."{$confirmUrl}\n\n"
                ."Otherwise the slot will be released automatically.\n\n"
                ."Best regards,\nCacheBuilder (cachebuilder.de)";
        } else {
            $defaultSubject = "CacheBuilder – Bitte bestätige deinen Termin: {$calendar->title}";
            $defaultBody = "Hallo {$booking->player_name},\n\n"
                ."vielen Dank für deine Reservierung für „{$calendar->title}“{$gc}.\n"
                ."Termin: {$slot}\n"
                ."Teamgröße: {$booking->team_size}\n\n"
                ."Bitte bestätige deinen Termin innerhalb von {$minutes} Minuten über diesen Link:\n"
                ."{$confirmUrl}\n\n"
                ."Andernfalls wird der Zeitslot automatisch wieder freigegeben.\n\n"
                ."Viele Grüße,\nCacheBuilder (cachebuilder.de)";
        }

        $vars = self::templateVars($calendar, $booking, [
            'bestaetigen_link' => $confirmUrl,
        ]);
        [$subject, $body] = self::applyCustomTemplate($calendar, 'confirm', $defaultSubject, $defaultBody, $vars);

        self::sendMail($booking->player_email, $subject, $body);
    }

    public static function sendBookingConfirmed(
        BookingCalendar $calendar,
        Booking $booking,
        bool $includeStartCode
    ): void {
        $isEn = $booking->locale === 'en';
        $slot = self::formatSlot($calendar, $booking);
        $gc = $calendar->gc_code !== '' ? " ({$calendar->gc_code})" : '';
        $manageUrl = self::baseUrl()."/book/{$calendar->slug}?cancel=".urlencode($booking->manage_token);
        $ics = IcsGenerator::generate($calendar, $booking, $includeStartCode);

        $codeLine = '';
        if ($includeStartCode && $booking->start_code) {
            $codeLine = $isEn
                ? "Start code: {$booking->start_code}\n"
                : "Startcode: {$booking->start_code}\n";
        } elseif ($booking->start_code && $calendar->start_code_delivery === 'before_slot') {
            $codeLine = $isEn
                ? "Start code: will be sent automatically {$calendar->start_code_hours_before} hour(s) before your slot.\n"
                : "Startcode: wird automatisch {$calendar->start_code_hours_before} Std. vor Terminbeginn per E-Mail zugesendet.\n";
        }

        $meetingLine = $calendar->meeting_point !== ''
            ? ($isEn ? "Meeting point: {$calendar->meeting_point}\n" : "Treffpunkt: {$calendar->meeting_point}\n")
            : '';

        if ($isEn) {
            $defaultSubject = "CacheBuilder – Booking confirmed: {$calendar->title}";
            $defaultBody = "Hello {$booking->player_name},\n\n"
                ."Your booking for \"{$calendar->title}\"{$gc} is confirmed!\n\n"
                ."Date & time: {$slot}\n"
                .$meetingLine
                ."Team size: {$booking->team_size}\n"
                .$codeLine
                ."\nAn .ics calendar invite is attached to this email.\n\n"
                ."Need to cancel? Use your personal link:\n{$manageUrl}\n\n"
                ."Have fun caching!\nCacheBuilder (cachebuilder.de)";
        } else {
            $defaultSubject = "CacheBuilder – Termin bestätigt: {$calendar->title}";
            $defaultBody = "Hallo {$booking->player_name},\n\n"
                ."dein Termin für „{$calendar->title}“{$gc} ist bestätigt!\n\n"
                ."Termin: {$slot}\n"
                .$meetingLine
                ."Teamgröße: {$booking->team_size}\n"
                .$codeLine
                ."\nEine .ics-Kalenderdatei findest du im Anhang.\n\n"
                ."Falls du doch nicht kannst, kannst du den Termin hier stornieren:\n{$manageUrl}\n\n"
                ."Viel Spaß beim Cachen!\nCacheBuilder (cachebuilder.de)";
        }

        $vars = self::templateVars($calendar, $booking, [
            'startcode' => ($includeStartCode && $booking->start_code) ? $booking->start_code : '',
        ]);
        [$subject, $body] = self::applyCustomTemplate($calendar, 'confirmed', $defaultSubject, $defaultBody, $vars);

        self::sendMail($booking->player_email, $subject, $body, $ics);
    }

    public static function sendReminder(
        BookingCalendar $calendar,
        Booking $booking,
        bool $includeStartCode
    ): void {
        $isEn = $booking->locale === 'en';
        $slot = self::formatSlot($calendar, $booking);
        $manageUrl = self::baseUrl()."/book/{$calendar->slug}?cancel=".urlencode($booking->manage_token);

        $codeLine = ($includeStartCode && $booking->start_code)
            ? ($isEn ? "Start code: {$booking->start_code}\n" : "Startcode: {$booking->start_code}\n")
            : '';
        $meetingLine = $calendar->meeting_point !== ''
            ? ($isEn ? "Meeting point: {$calendar->meeting_point}\n" : "Treffpunkt: {$calendar->meeting_point}\n")
            : '';

        if ($isEn) {
            $defaultSubject = "CacheBuilder – Reminder: {$calendar->title}";
            $defaultBody = "Hello {$booking->player_name},\n\n"
                ."Reminder for your upcoming cache slot:\n"
                ."Cache: {$calendar->title}\n"
                ."Date & time: {$slot}\n"
                .$meetingLine
                .$codeLine
                ."\nManage / cancel booking:\n{$manageUrl}\n\n"
                ."Have fun!\nCacheBuilder (cachebuilder.de)";
        } else {
            $defaultSubject = "CacheBuilder – Erinnerung: {$calendar->title}";
            $defaultBody = "Hallo {$booking->player_name},\n\n"
                ."kurze Erinnerung an deinen gebuchten Cache-Termin:\n"
                ."Cache: {$calendar->title}\n"
                ."Termin: {$slot}\n"
                .$meetingLine
                .$codeLine
                ."\nFalls etwas dazwischenkommt, bitte rechtzeitig stornieren:\n{$manageUrl}\n\n"
                ."Viel Spaß!\nCacheBuilder (cachebuilder.de)";
        }

        $vars = self::templateVars($calendar, $booking, [
            'startcode' => ($includeStartCode && $booking->start_code) ? $booking->start_code : '',
        ]);
        [$subject, $body] = self::applyCustomTemplate($calendar, 'reminder', $defaultSubject, $defaultBody, $vars);

        self::sendMail($booking->player_email, $subject, $body);
    }

    public static function sendDelayedStartCode(BookingCalendar $calendar, Booking $booking): void
    {
        if (! $booking->start_code) {
            return;
        }
        $isEn = $booking->locale === 'en';
        $slot = self::formatSlot($calendar, $booking);

        if ($isEn) {
            $defaultSubject = "CacheBuilder – Your start code for {$calendar->title}";
            $defaultBody = "Hello {$booking->player_name},\n\n"
                ."Here is your start code for \"{$calendar->title}\" ({$slot}):\n\n"
                ."Start code: {$booking->start_code}\n\n"
                ."Have a great adventure!\nCacheBuilder (cachebuilder.de)";
        } else {
            $defaultSubject = "CacheBuilder – Dein Startcode für {$calendar->title}";
            $defaultBody = "Hallo {$booking->player_name},\n\n"
                ."hier ist dein Startcode für „{$calendar->title}“ ({$slot}):\n\n"
                ."Startcode: {$booking->start_code}\n\n"
                ."Viel Erfolg und Spaß!\nCacheBuilder (cachebuilder.de)";
        }

        $vars = self::templateVars($calendar, $booking, [
            'startcode' => $booking->start_code,
        ]);
        [$subject, $body] = self::applyCustomTemplate($calendar, 'startCode', $defaultSubject, $defaultBody, $vars);

        self::sendMail($booking->player_email, $subject, $body);
    }

    public static function sendCancellationNotice(
        BookingCalendar $calendar,
        Booking $booking,
        string $reason = '',
        bool $byOwner = false
    ): void {
        $isEn = $booking->locale === 'en';
        $slot = self::formatSlot($calendar, $booking);
        $reasonLine = $reason !== ''
            ? ($isEn ? "Note: {$reason}\n" : "Hinweis: {$reason}\n")
            : '';

        if ($isEn) {
            $defaultSubject = "CacheBuilder – Booking cancelled: {$calendar->title}";
            $intro = $byOwner
                ? "Your booking for \"{$calendar->title}\" ({$slot}) has been cancelled by the cache owner."
                : "Your booking for \"{$calendar->title}\" ({$slot}) has been cancelled as requested.";
            $defaultBody = "Hello {$booking->player_name},\n\n{$intro}\n{$reasonLine}\nBest regards,\nCacheBuilder (cachebuilder.de)";
        } else {
            $defaultSubject = "CacheBuilder – Termin storniert: {$calendar->title}";
            $intro = $byOwner
                ? "dein Termin für „{$calendar->title}“ ({$slot}) wurde vom Cache-Owner storniert."
                : "dein Termin für „{$calendar->title}“ ({$slot}) wurde wie gewünscht storniert.";
            $defaultBody = "Hallo {$booking->player_name},\n\n{$intro}\n{$reasonLine}\nViele Grüße,\nCacheBuilder (cachebuilder.de)";
        }

        $vars = self::templateVars($calendar, $booking, [
            'grund' => $reason,
        ]);
        [$subject, $body] = self::applyCustomTemplate($calendar, 'cancel', $defaultSubject, $defaultBody, $vars);

        self::sendMail($booking->player_email, $subject, $body);
    }

    public static function sendMaintenanceNotice(
        BookingCalendar $calendar,
        Booking $booking,
        string $message,
        bool $cancelled = false
    ): void {
        $isEn = $booking->locale === 'en';
        $slot = self::formatSlot($calendar, $booking);

        if ($isEn) {
            $subject = $cancelled
                ? "CacheBuilder – Maintenance cancellation: {$calendar->title}"
                : "CacheBuilder – Maintenance notice: {$calendar->title}";
            $statusLine = $cancelled
                ? "Your booking on {$slot} has been cancelled due to maintenance.\n\n"
                : "Important notice regarding your booking on {$slot}:\n\n";
            $body = "Hello {$booking->player_name},\n\n{$statusLine}{$message}\n\nBest regards,\nCacheBuilder (cachebuilder.de)";
        } else {
            $subject = $cancelled
                ? "CacheBuilder – Termin wegen Wartung abgesagt: {$calendar->title}"
                : "CacheBuilder – Wartungshinweis: {$calendar->title}";
            $statusLine = $cancelled
                ? "dein Termin am {$slot} musste wegen Wartungsarbeiten leider abgesagt werden.\n\n"
                : "wichtiger Hinweis zu deinem Termin am {$slot}:\n\n";
            $body = "Hallo {$booking->player_name},\n\n{$statusLine}{$message}\n\nViele Grüße,\nCacheBuilder (cachebuilder.de)";
        }

        self::sendMail($booking->player_email, $subject, $body);
    }
}
