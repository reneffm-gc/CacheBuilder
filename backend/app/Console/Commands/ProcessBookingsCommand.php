<?php

namespace App\Console\Commands;

use App\Support\CalendarSlotService;
use Illuminate\Console\Command;

class ProcessBookingsCommand extends Command
{
    protected $signature = 'bookings:process';

    protected $description = 'Gibt abgelaufene Reservierungen frei, versendet Erinnerungen/Startcodes und anonymisiert alte Buchungen (DSGVO).';

    public function handle(): int
    {
        $stats = CalendarSlotService::processScheduledTasks();

        $this->info(sprintf(
            'bookings:process fertig — expired: %d, reminders: %d, startCodes: %d, anonymized: %d',
            $stats['expired'],
            $stats['remindersSent'],
            $stats['startCodesSent'],
            $stats['anonymized']
        ));

        return self::SUCCESS;
    }
}
