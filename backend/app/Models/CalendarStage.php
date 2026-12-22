<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CalendarStage extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'calendar_id',
        'stage_type',
        'sort_order',
        'title',
        'body',
        'spoiler_text',
        'qr_token',
        'activation_code',
        'code_case_sensitive',
        'require_access_code',
        'background_media_id',
        'audio_media_id',
        'views_count',
    ];

    protected function casts(): array
    {
        return [
            'sort_order' => 'integer',
            'code_case_sensitive' => 'boolean',
            'require_access_code' => 'boolean',
            'views_count' => 'integer',
        ];
    }

    public function calendar(): BelongsTo
    {
        return $this->belongsTo(BookingCalendar::class, 'calendar_id');
    }

    public function toOwnerArray(?string $bgUrl = null, ?string $audioUrl = null): array
    {
        return [
            'id' => $this->id,
            'calendarId' => $this->calendar_id,
            'stageType' => $this->stage_type,
            'sortOrder' => (int) $this->sort_order,
            'title' => $this->title,
            'body' => $this->body,
            'spoilerText' => $this->spoiler_text,
            'qrToken' => $this->qr_token,
            'activationCode' => $this->activation_code,
            'codeCaseSensitive' => (bool) $this->code_case_sensitive,
            'requireAccessCode' => (bool) $this->require_access_code,
            'backgroundMediaId' => $this->background_media_id,
            'backgroundMediaUrl' => $bgUrl,
            'audioMediaId' => $this->audio_media_id,
            'audioMediaUrl' => $audioUrl,
            'viewsCount' => (int) $this->views_count,
            'createdAt' => $this->created_at?->toIso8601String(),
            'updatedAt' => $this->updated_at?->toIso8601String(),
        ];
    }

    public function toPublicArray(
        BookingCalendar $calendar,
        bool $unlocked,
        ?string $bgUrl = null,
        ?string $audioUrl = null,
        ?string $lockReason = null
    ): array {
        return [
            'id' => $this->id,
            'stageType' => $this->stage_type,
            'title' => $this->title,
            'qrToken' => $this->qr_token,
            'locked' => ! $unlocked,
            'lockReason' => $unlocked ? null : ($lockReason ?? 'access_code_required'),
            'requireAccessCode' => (bool) $this->require_access_code,
            'body' => $unlocked ? $this->body : '',
            'spoilerText' => $unlocked ? $this->spoiler_text : '',
            'backgroundMediaUrl' => $bgUrl,
            'audioMediaUrl' => $unlocked ? $audioUrl : null,
            'calendar' => $calendar->toPublicArray(),
        ];
    }
}
