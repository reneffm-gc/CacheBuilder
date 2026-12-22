<?php

namespace App\Models;

use App\Support\CalendarAccessService;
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
        'booking_enabled',
        'maintenance_note',
        'custom_texts_json',
        'email_templates_json',
        'background_media_id',
        'open_access_json',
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
            'booking_enabled' => 'boolean',
            'custom_texts_json' => 'array',
            'email_templates_json' => 'array',
            'open_access_json' => 'array',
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

    public function mediaFiles(): HasMany
    {
        return $this->hasMany(CalendarMediaFile::class, 'calendar_id');
    }

    public function stages(): HasMany
    {
        return $this->hasMany(CalendarStage::class, 'calendar_id')->orderBy('sort_order')->orderBy('created_at');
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

    public function getNormalizedCustomTexts(): array
    {
        $raw = is_array($this->custom_texts_json) ? $this->custom_texts_json : [];

        return [
            'intro' => trim((string) ($raw['intro'] ?? '')),
            'rules' => trim((string) ($raw['rules'] ?? '')),
            'confirmation' => trim((string) ($raw['confirmation'] ?? '')),
            'footer' => trim((string) ($raw['footer'] ?? '')),
        ];
    }

    public function getNormalizedEmailTemplates(): array
    {
        $raw = is_array($this->email_templates_json) ? $this->email_templates_json : [];
        $out = [];
        foreach (['confirm', 'confirmed', 'reminder', 'startCode', 'cancel'] as $key) {
            $entry = is_array($raw[$key] ?? null) ? $raw[$key] : [];
            $out[$key] = [
                'subject' => trim((string) ($entry['subject'] ?? '')),
                'body' => trim((string) ($entry['body'] ?? '')),
            ];
        }

        return $out;
    }

    public function getNormalizedOpenAccess(): array
    {
        $raw = is_array($this->open_access_json) ? $this->open_access_json : [];
        $weekdays = array_values(array_unique(array_map(
            'intval',
            array_filter($raw['weekdays'] ?? [0, 1, 2, 3, 4, 5, 6], static fn ($d) => is_numeric($d) && (int) $d >= 0 && (int) $d <= 6)
        )));
        sort($weekdays);

        return [
            'enabled' => (bool) ($raw['enabled'] ?? false),
            'generalCode' => trim((string) ($raw['generalCode'] ?? '')),
            'startDate' => trim((string) ($raw['startDate'] ?? '')),
            'endDate' => trim((string) ($raw['endDate'] ?? '')),
            'weekdays' => $weekdays,
            'startTime' => trim((string) ($raw['startTime'] ?? '00:00')),
            'endTime' => trim((string) ($raw['endTime'] ?? '23:59')),
            'note' => trim((string) ($raw['note'] ?? '')),
        ];
    }

    public function getBackgroundMediaUrl(): ?string
    {
        if (! $this->background_media_id) {
            return null;
        }
        $media = $this->relationLoaded('mediaFiles')
            ? $this->mediaFiles->firstWhere('id', $this->background_media_id)
            : CalendarMediaFile::where('calendar_id', $this->id)->where('id', $this->background_media_id)->first();

        return $media?->getUrl();
    }

    public function toOwnerArray(int $upcomingCount = 0, ?int $stagesCount = null): array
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
            'bookingEnabled' => (bool) $this->booking_enabled,
            'maintenanceNote' => $this->maintenance_note,
            'customTexts' => $this->getNormalizedCustomTexts(),
            'emailTemplates' => $this->getNormalizedEmailTemplates(),
            'backgroundMediaId' => $this->background_media_id,
            'backgroundMediaUrl' => $this->getBackgroundMediaUrl(),
            'openAccess' => $this->getNormalizedOpenAccess(),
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
            'stagesCount' => $stagesCount ?? ($this->relationLoaded('stages') ? $this->stages->count() : $this->stages()->count()),
            'createdAt' => $this->created_at?->toIso8601String(),
            'updatedAt' => $this->updated_at?->toIso8601String(),
        ];
    }

    public function toPublicArray(?string $gameSlug = null): array
    {
        $openAccess = $this->getNormalizedOpenAccess();
        $activeNow = CalendarAccessService::isOpenAccessWindowActive($openAccess, $this->timezone ?: 'Europe/Berlin');

        $hasStages = $this->relationLoaded('stages')
            ? $this->stages->isNotEmpty()
            : $this->stages()->exists();
        $hasCodewordStages = $this->relationLoaded('stages')
            ? $this->stages->contains(static fn (CalendarStage $s) => trim($s->activation_code) !== '')
            : $this->stages()->where('activation_code', '!=', '')->exists();

        return [
            'id' => $this->id,
            'slug' => $this->slug,
            'title' => $this->title,
            'gcCode' => $this->gc_code,
            'description' => $this->description,
            'meetingPoint' => $this->meeting_point,
            'timezone' => $this->timezone,
            'status' => $this->status,
            'bookingEnabled' => (bool) $this->booking_enabled,
            'maintenanceNote' => $this->maintenance_note,
            'customTexts' => $this->getNormalizedCustomTexts(),
            'backgroundMediaUrl' => $this->getBackgroundMediaUrl(),
            'hasStages' => $hasStages,
            'hasCodewordStages' => $hasCodewordStages,
            'openAccess' => [
                'enabled' => $openAccess['enabled'],
                'activeNow' => $activeNow,
                'requiresCode' => $openAccess['generalCode'] !== '',
                'startDate' => $openAccess['startDate'],
                'endDate' => $openAccess['endDate'],
                'weekdays' => $openAccess['weekdays'],
                'startTime' => $openAccess['startTime'],
                'endTime' => $openAccess['endTime'],
                'note' => $openAccess['note'],
            ],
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
