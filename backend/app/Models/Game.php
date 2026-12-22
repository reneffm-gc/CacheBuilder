<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Game extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'owner_id',
        'slug',
        'title',
        'description',
        'status',
        'beta_token',
        'schema_version',
        'definition_json',
        'starts_count',
        'completions_count',
    ];

    protected function casts(): array
    {
        return [
            'schema_version' => 'integer',
            'definition_json' => 'array',
            'starts_count' => 'integer',
            'completions_count' => 'integer',
        ];
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_id');
    }

    public function mediaFiles(): HasMany
    {
        return $this->hasMany(MediaFile::class, 'game_id');
    }

    public function toFrontendArray(bool $includeBetaToken = false): array
    {
        $def = is_array($this->definition_json) ? $this->definition_json : [];
        $meta = is_array($def['meta'] ?? null) ? $def['meta'] : [];

        $meta['title'] = $this->title;
        $meta['description'] = $this->description;
        $meta['updatedAt'] = $this->updated_at?->toIso8601String() ?? ($meta['updatedAt'] ?? now()->toIso8601String());
        $meta['createdAt'] = $this->created_at?->toIso8601String() ?? ($meta['createdAt'] ?? now()->toIso8601String());

        $def['id'] = $this->id;
        $def['ownerId'] = (int) $this->owner_id;
        $def['slug'] = $this->slug;
        $def['status'] = $this->status;
        $def['schemaVersion'] = $this->schema_version;
        $def['meta'] = $meta;
        $def['stats'] = [
            'startsCount' => (int) ($this->starts_count ?? 0),
            'completionsCount' => (int) ($this->completions_count ?? 0),
        ];

        if ($includeBetaToken) {
            $def['betaToken'] = $this->beta_token;
        } else {
            unset($def['betaToken']);
        }

        return $def;
    }
}
