<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Booking extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'calendar_id',
        'slot_date',
        'slot_time',
        'slot_start_at',
        'slot_end_at',
        'status',
        'player_name',
        'player_email',
        'team_size',
        'note',
        'locale',
        'start_code',
        'confirm_token',
        'manage_token',
        'confirmed_at',
        'cancelled_at',
        'expires_at',
        'reminder_sent_at',
        'start_code_sent_at',
        'anonymized_at',
    ];

    protected function casts(): array
    {
        return [
            'slot_start_at' => 'datetime',
            'slot_end_at' => 'datetime',
            'team_size' => 'integer',
            'confirmed_at' => 'datetime',
            'cancelled_at' => 'datetime',
            'expires_at' => 'datetime',
            'reminder_sent_at' => 'datetime',
            'start_code_sent_at' => 'datetime',
            'anonymized_at' => 'datetime',
        ];
    }

    public function calendar(): BelongsTo
    {
        return $this->belongsTo(BookingCalendar::class, 'calendar_id');
    }

    public function isStartCodeVisibleToPlayer(BookingCalendar $calendar): bool
    {
        if ($this->status !== 'confirmed' || ! $this->start_code) {
            return false;
        }

        if ($calendar->start_code_delivery === 'before_slot') {
            return $this->start_code_sent_at !== null;
        }

        return true;
    }

    public function toOwnerArray(): array
    {
        return [
            'id' => $this->id,
            'calendarId' => $this->calendar_id,
            'slotDate' => $this->slot_date,
            'slotTime' => $this->slot_time,
            'slotStartAt' => $this->slot_start_at?->toIso8601String(),
            'slotEndAt' => $this->slot_end_at?->toIso8601String(),
            'status' => $this->status,
            'playerName' => $this->player_name,
            'playerEmail' => $this->player_email,
            'teamSize' => (int) $this->team_size,
            'note' => $this->note,
            'locale' => $this->locale,
            'startCode' => $this->start_code,
            'confirmedAt' => $this->confirmed_at?->toIso8601String(),
            'cancelledAt' => $this->cancelled_at?->toIso8601String(),
            'expiresAt' => $this->expires_at?->toIso8601String(),
            'reminderSentAt' => $this->reminder_sent_at?->toIso8601String(),
            'startCodeSentAt' => $this->start_code_sent_at?->toIso8601String(),
            'anonymizedAt' => $this->anonymized_at?->toIso8601String(),
            'createdAt' => $this->created_at?->toIso8601String(),
        ];
    }

    public function toPlayerArray(BookingCalendar $calendar): array
    {
        $visibleCode = $this->isStartCodeVisibleToPlayer($calendar);

        return [
            'id' => $this->id,
            'calendarSlug' => $calendar->slug,
            'calendarTitle' => $calendar->title,
            'gcCode' => $calendar->gc_code,
            'meetingPoint' => $calendar->meeting_point,
            'slotDate' => $this->slot_date,
            'slotTime' => $this->slot_time,
            'slotStartAt' => $this->slot_start_at?->toIso8601String(),
            'slotEndAt' => $this->slot_end_at?->toIso8601String(),
            'status' => $this->status,
            'playerName' => $this->player_name,
            'teamSize' => (int) $this->team_size,
            'startCode' => $visibleCode ? $this->start_code : null,
            'startCodePending' => $this->status === 'confirmed'
                && $this->start_code !== null
                && ! $visibleCode,
            'startCodeHoursBefore' => (int) $calendar->start_code_hours_before,
            'manageToken' => $this->manage_token,
            'confirmedAt' => $this->confirmed_at?->toIso8601String(),
            'cancelledAt' => $this->cancelled_at?->toIso8601String(),
            'expiresAt' => $this->expires_at?->toIso8601String(),
        ];
    }
}
