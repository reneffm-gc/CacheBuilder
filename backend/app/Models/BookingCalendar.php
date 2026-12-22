<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class BookingCalendar extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'owner_id',
        'game_id',
        'slug',
        'title',
        'gc_code',
        'description',
        'meeting_point',
        'timezone',
        'status',
        'maintenance_note',
        'slot_duration_minutes',
        'buffer_minutes',
        'max_teams_per_slot',
        'max_persons_per_team',
        'min_lead_hours',
        'max_advance_days',
        'schedule_json',
        'start_code_mode',
        'fixed_start_code',
        'start_code_prefix',
        'start_code_delivery',
        'start_code_hours_before',
        'require_email_confirm',
        'pending_expire_minutes',
        'reminder_hours_before',
        'retention_days',
    ];

    protected function casts(): array
    {
        return [
            'slot_duration_minutes' => 'integer',
            'buffer_minutes' => 'integer',
            'max_teams_per_slot' => 'integer',
            'max_persons_per_team' => 'integer',
            'min_lead_hours' => 'integer',
            'max_advance_days' => 'integer',
            'schedule_json' => 'array',
            'start_code_hours_before' => 'integer',
            'require_email_confirm' => 'boolean',
            'pending_expire_minutes' => 'integer',
            'reminder_hours_before' => 'integer',
            'retention_days' => 'integer',
        ];
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_id');
    }

    public function game(): BelongsTo
    {
        return $this->belongsTo(Game::class, 'game_id');
    }

    public function bookings(): HasMany
    {
        return $this->hasMany(Booking::class, 'calendar_id');
    }

    public function getNormalizedSchedule(): array
    {
        $raw = is_array($this->schedule_json) ? $this->schedule_json : [];
        $weekdays = array_values(array_unique(array_map(
            'intval',
            array_filter($raw['weekdays'] ?? [0, 1, 2, 3, 4, 5, 6], static fn ($d) => is_numeric($d) && (int) $d >= 0 && (int) $d <= 6)
        )));
        sort($weekdays);

        $slotTimes = array_values(array_unique(array_filter(
            array_map(static fn ($t) => trim((string) $t), is_array($raw['slotTimes'] ?? null) ? $raw['slotTimes'] : []),
            static fn ($t) => preg_match('/^\d{2}:\d{2}$/', $t) === 1
        )));
        sort($slotTimes);

        $blockedDates = array_values(array_unique(array_filter(
            array_map(static fn ($d) => trim((string) $d), is_array($raw['blockedDates'] ?? null) ? $raw['blockedDates'] : []),
            static fn ($d) => preg_match('/^\d{4}-\d{2}-\d{2}$/', $d) === 1
        )));
        sort($blockedDates);

        return [
            'weekdays' => $weekdays,
            'slotTimes' => $slotTimes,
            'blockedDates' => $blockedDates,
        ];
    }

    public function toOwnerArray(int $upcomingCount = 0): array
    {
        return [
            'id' => $this->id,
            'ownerId' => (int) $this->owner_id,
            'gameId' => $this->game_id,
            'slug' => $this->slug,
            'title' => $this->title,
            'gcCode' => $this->gc_code,
            'description' => $this->description,
            'meetingPoint' => $this->meeting_point,
            'timezone' => $this->timezone,
            'status' => $this->status,
            'maintenanceNote' => $this->maintenance_note,
            'slotDurationMinutes' => (int) $this->slot_duration_minutes,
            'bufferMinutes' => (int) $this->buffer_minutes,
            'maxTeamsPerSlot' => (int) $this->max_teams_per_slot,
            'maxPersonsPerTeam' => (int) $this->max_persons_per_team,
            'minLeadHours' => (int) $this->min_lead_hours,
            'maxAdvanceDays' => (int) $this->max_advance_days,
            'schedule' => $this->getNormalizedSchedule(),
            'startCodeMode' => $this->start_code_mode,
            'fixedStartCode' => $this->fixed_start_code,
            'startCodePrefix' => $this->start_code_prefix,
            'startCodeDelivery' => $this->start_code_delivery,
            'startCodeHoursBefore' => (int) $this->start_code_hours_before,
            'requireEmailConfirm' => (bool) $this->require_email_confirm,
            'pendingExpireMinutes' => (int) $this->pending_expire_minutes,
            'reminderHoursBefore' => (int) $this->reminder_hours_before,
            'retentionDays' => (int) $this->retention_days,
            'upcomingCount' => $upcomingCount,
            'createdAt' => $this->created_at?->toIso8601String(),
            'updatedAt' => $this->updated_at?->toIso8601String(),
        ];
    }

    public function toPublicArray(?string $gameSlug = null): array
    {
        return [
            'id' => $this->id,
            'slug' => $this->slug,
            'title' => $this->title,
            'gcCode' => $this->gc_code,
            'description' => $this->description,
            'meetingPoint' => $this->meeting_point,
            'timezone' => $this->timezone,
            'status' => $this->status,
            'maintenanceNote' => $this->maintenance_note,
            'slotDurationMinutes' => (int) $this->slot_duration_minutes,
            'maxTeamsPerSlot' => (int) $this->max_teams_per_slot,
            'maxPersonsPerTeam' => (int) $this->max_persons_per_team,
            'minLeadHours' => (int) $this->min_lead_hours,
            'maxAdvanceDays' => (int) $this->max_advance_days,
            'hasStartCode' => $this->start_code_mode !== 'none',
            'startCodeDelivery' => $this->start_code_delivery,
            'startCodeHoursBefore' => (int) $this->start_code_hours_before,
            'requireEmailConfirm' => (bool) $this->require_email_confirm,
            'pendingExpireMinutes' => (int) $this->pending_expire_minutes,
            'reminderHoursBefore' => (int) $this->reminder_hours_before,
            'retentionDays' => (int) $this->retention_days,
            'linkedGameSlug' => $gameSlug,
        ];
    }
}
