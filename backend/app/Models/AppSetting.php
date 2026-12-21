<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AppSetting extends Model
{
    public const REGISTRATION_ENABLED_KEY = 'registration_enabled';
    public const MAIL_MAILER_KEY = 'mail_mailer';
    public const MAIL_HOST_KEY = 'mail_host';
    public const MAIL_PORT_KEY = 'mail_port';
    public const MAIL_ENCRYPTION_KEY = 'mail_encryption';
    public const MAIL_USERNAME_KEY = 'mail_username';
    public const MAIL_PASSWORD_KEY = 'mail_password';
    public const MAIL_FROM_ADDRESS_KEY = 'mail_from_address';
    public const MAIL_FROM_NAME_KEY = 'mail_from_name';
    public const REQUIRE_EMAIL_VERIFICATION_KEY = 'require_email_verification';

    protected $primaryKey = 'key';

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'key',
        'value',
    ];

    public static function getBool(string $key, bool $default = true): bool
    {
        $setting = static::find($key);
        if (! $setting) {
            return $default;
        }

        return filter_var($setting->value, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE) ?? $default;
    }

    public static function setBool(string $key, bool $value): void
    {
        static::updateOrCreate(
            ['key' => $key],
            ['value' => $value ? '1' : '0']
        );
    }

    public static function getString(string $key, string $default = ''): string
    {
        $setting = static::find($key);
        if (! $setting || $setting->value === null) {
            return $default;
        }

        return (string) $setting->value;
    }

    public static function setString(string $key, string $value): void
    {
        static::updateOrCreate(
            ['key' => $key],
            ['value' => $value]
        );
    }

    public static function isRegistrationEnabled(): bool
    {
        return static::getBool(self::REGISTRATION_ENABLED_KEY, true);
    }
}
