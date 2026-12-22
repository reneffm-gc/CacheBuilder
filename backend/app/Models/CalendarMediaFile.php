<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Storage;

class CalendarMediaFile extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'calendar_id',
        'kind',
        'label',
        'mime_type',
        'original_name',
        'storage_path',
        'size_bytes',
    ];

    protected function casts(): array
    {
        return [
            'size_bytes' => 'integer',
        ];
    }

    public function calendar(): BelongsTo
    {
        return $this->belongsTo(BookingCalendar::class, 'calendar_id');
    }

    public function getUrl(): string
    {
        return Storage::disk('public')->url($this->storage_path);
    }

    public function toFrontendArray(): array
    {
        return [
            'id' => $this->id,
            'calendarId' => $this->calendar_id,
            'kind' => $this->kind,
            'label' => $this->label,
            'mimeType' => $this->mime_type,
            'originalName' => $this->original_name,
            'url' => $this->getUrl(),
            'sizeBytes' => (int) $this->size_bytes,
            'createdAt' => $this->created_at?->toIso8601String(),
        ];
    }
}
