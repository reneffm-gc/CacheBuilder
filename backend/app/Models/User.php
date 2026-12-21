<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    use HasApiTokens, HasFactory, Notifiable;

    protected $fillable = [
        'name',
        'email',
        'password',
        'is_admin',
        'is_blocked',
        'blocked_at',
        'failed_login_attempts',
        'last_failed_login_at',
    ];

    protected $hidden = [
        'password',
        'remember_token',
    ];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'is_admin' => 'boolean',
            'is_blocked' => 'boolean',
            'blocked_at' => 'datetime',
            'failed_login_attempts' => 'integer',
            'last_failed_login_at' => 'datetime',
        ];
    }

    public function games(): HasMany
    {
        return $this->hasMany(Game::class, 'owner_id');
    }

    public function isSuperAdmin(): bool
    {
        $adminEmails = config('cachebuilder.admin_emails', ['mail@renebretz.de']);

        return in_array(strtolower((string) $this->email), $adminEmails, true);
    }

    public function isAdmin(): bool
    {
        return (bool) $this->is_admin || $this->isSuperAdmin();
    }

    public function toFrontendArray(): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'isAdmin' => $this->isAdmin(),
            'isSuperAdmin' => $this->isSuperAdmin(),
            'isBlocked' => (bool) $this->is_blocked,
            'emailVerified' => $this->email_verified_at !== null,
        ];
    }

    public function toAdminArray(): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'isAdmin' => $this->isAdmin(),
            'isSuperAdmin' => $this->isSuperAdmin(),
            'isBlocked' => (bool) $this->is_blocked,
            'blockedAt' => $this->blocked_at?->toIso8601String(),
            'emailVerified' => $this->email_verified_at !== null,
            'gamesCount' => (int) ($this->games_count ?? 0),
            'createdAt' => $this->created_at?->toIso8601String(),
        ];
    }
}
