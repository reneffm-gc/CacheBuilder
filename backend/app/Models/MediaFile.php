<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class MediaFile extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'game_id',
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

    public function game(): BelongsTo
    {
        return $this->belongsTo(Game::class, 'game_id');
    }

    public function toFrontendArray(): array
    {
        return [
            'id' => $this->id,
            'kind' => $this->kind,
            'label' => $this->label,
            'url' => '/storage/'.ltrim($this->storage_path, '/'),
            'mimeType' => $this->mime_type,
            'sizeBytes' => $this->size_bytes,
        ];
    }
}
