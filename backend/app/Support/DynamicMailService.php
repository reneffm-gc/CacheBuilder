<?php

namespace App\Support;

use App\Models\AppSetting;
use App\Models\User;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Mail;

class DynamicMailService
{
    public static function getConfigForAdmin(): array
    {
        $encryptedPassword = AppSetting::getString(AppSetting::MAIL_PASSWORD_KEY, '');

        return [
            'mailer' => AppSetting::getString(AppSetting::MAIL_MAILER_KEY, (string) config('mail.default', 'log')),
            'host' => AppSetting::getString(AppSetting::MAIL_HOST_KEY, (string) config('mail.mailers.smtp.host', '')),
            'port' => (int) AppSetting::getString(AppSetting::MAIL_PORT_KEY, (string) config('mail.mailers.smtp.port', '587')),
            'encryption' => AppSetting::getString(AppSetting::MAIL_ENCRYPTION_KEY, 'tls'),
            'username' => AppSetting::getString(AppSetting::MAIL_USERNAME_KEY, (string) config('mail.mailers.smtp.username', '')),
            'hasPassword' => $encryptedPassword !== '',
            'fromAddress' => AppSetting::getString(AppSetting::MAIL_FROM_ADDRESS_KEY, (string) config('mail.from.address', 'noreply@cachebuilder.de')),
            'fromName' => AppSetting::getString(AppSetting::MAIL_FROM_NAME_KEY, (string) config('mail.from.name', 'CacheBuilder')),
            'requireEmailVerification' => self::isVerificationRequired(),
        ];
    }

    public static function saveConfig(array $data): array
    {
        if (array_key_exists('mailer', $data)) {
            AppSetting::setString(AppSetting::MAIL_MAILER_KEY, (string) $data['mailer']);
        }
        if (array_key_exists('host', $data)) {
            AppSetting::setString(AppSetting::MAIL_HOST_KEY, (string) ($data['host'] ?? ''));
        }
        if (array_key_exists('port', $data) && $data['port'] !== null) {
            AppSetting::setString(AppSetting::MAIL_PORT_KEY, (string) (int) $data['port']);
        }
        if (array_key_exists('encryption', $data)) {
            AppSetting::setString(AppSetting::MAIL_ENCRYPTION_KEY, (string) ($data['encryption'] ?? ''));
        }
        if (array_key_exists('username', $data)) {
            AppSetting::setString(AppSetting::MAIL_USERNAME_KEY, (string) ($data['username'] ?? ''));
        }
        if (! empty($data['clearPassword'])) {
            AppSetting::setString(AppSetting::MAIL_PASSWORD_KEY, '');
        } elseif (! empty($data['password'])) {
            AppSetting::setString(
                AppSetting::MAIL_PASSWORD_KEY,
                Crypt::encryptString((string) $data['password'])
            );
        }
        if (array_key_exists('fromAddress', $data)) {
            AppSetting::setString(AppSetting::MAIL_FROM_ADDRESS_KEY, (string) ($data['fromAddress'] ?? ''));
        }
        if (array_key_exists('fromName', $data)) {
            AppSetting::setString(AppSetting::MAIL_FROM_NAME_KEY, (string) ($data['fromName'] ?? 'CacheBuilder'));
        }
        if (array_key_exists('requireEmailVerification', $data)) {
            AppSetting::setBool(
                AppSetting::REQUIRE_EMAIL_VERIFICATION_KEY,
                (bool) $data['requireEmailVerification']
            );
        }

        return self::getConfigForAdmin();
    }

    public static function isVerificationRequired(): bool
    {
        return AppSetting::getBool(AppSetting::REQUIRE_EMAIL_VERIFICATION_KEY, false);
    }

    public static function applyRuntimeConfig(): void
    {
        $mailer = AppSetting::getString(AppSetting::MAIL_MAILER_KEY, (string) config('mail.default', 'log'));
        $host = AppSetting::getString(AppSetting::MAIL_HOST_KEY, (string) config('mail.mailers.smtp.host', ''));
        $port = (int) AppSetting::getString(AppSetting::MAIL_PORT_KEY, (string) config('mail.mailers.smtp.port', '587'));
        $encryption = AppSetting::getString(AppSetting::MAIL_ENCRYPTION_KEY, 'tls');
        $username = AppSetting::getString(AppSetting::MAIL_USERNAME_KEY, (string) config('mail.mailers.smtp.username', ''));
        $encryptedPassword = AppSetting::getString(AppSetting::MAIL_PASSWORD_KEY, '');
        $fromAddress = AppSetting::getString(AppSetting::MAIL_FROM_ADDRESS_KEY, (string) config('mail.from.address', 'noreply@cachebuilder.de'));
        $fromName = AppSetting::getString(AppSetting::MAIL_FROM_NAME_KEY, (string) config('mail.from.name', 'CacheBuilder'));

        $password = null;
        if ($encryptedPassword !== '') {
            try {
                $password = Crypt::decryptString($encryptedPassword);
            } catch (\Throwable) {
                $password = null;
            }
        }

        config([
            'mail.default' => $mailer,
            'mail.mailers.smtp.transport' => 'smtp',
            'mail.mailers.smtp.host' => $host,
            'mail.mailers.smtp.port' => $port > 0 ? $port : 587,
            'mail.mailers.smtp.encryption' => $encryption !== '' ? $encryption : null,
            'mail.mailers.smtp.scheme' => $encryption === 'ssl' ? 'smtps' : 'smtp',
            'mail.mailers.smtp.username' => $username !== '' ? $username : null,
            'mail.mailers.smtp.password' => $password,
            'mail.from.address' => $fromAddress !== '' ? $fromAddress : 'noreply@cachebuilder.de',
            'mail.from.name' => $fromName !== '' ? $fromName : 'CacheBuilder',
        ]);

        $root = Mail::getFacadeRoot();
        if (is_object($root) && method_exists($root, 'purge')) {
            $root->purge('smtp');
        }
    }

    public static function sendPlainMail(string $to, string $subject, string $body): void
    {
        if (! app()->environment('testing')) {
            self::applyRuntimeConfig();
        }

        Mail::raw($body, static function ($message) use ($to, $subject) {
            $message->to($to)->subject($subject);
        });
    }

    public static function buildVerificationUrl(User $user): string
    {
        $hash = sha1(strtolower((string) $user->email));
        $expires = time() + 86400; // 24 h
        $signature = hash_hmac('sha256', "{$user->id}|{$hash}|{$expires}", (string) config('app.key'));
        $baseUrl = rtrim((string) config('app.url', 'https://cachebuilder.de'), '/');

        return $baseUrl.'/verify-email?'.http_build_query([
            'id' => $user->id,
            'hash' => $hash,
            'expires' => $expires,
            'signature' => $signature,
        ]);
    }

    public static function verifySignedParams(User $user, string $hash, int $expires, string $signature): bool
    {
        if ($expires < time()) {
            return false;
        }

        $expectedHash = sha1(strtolower((string) $user->email));
        if (! hash_equals($expectedHash, $hash)) {
            return false;
        }

        $expectedSignature = hash_hmac('sha256', "{$user->id}|{$expectedHash}|{$expires}", (string) config('app.key'));

        return hash_equals($expectedSignature, $signature);
    }

    public static function sendVerificationEmail(User $user, string $locale = 'de'): void
    {
        $url = self::buildVerificationUrl($user);

        if ($locale === 'en') {
            $subject = 'CacheBuilder – Please verify your email address';
            $body = "Hello {$user->name},\n\n"
                ."Please confirm your email address for CacheBuilder by opening the link below (valid for 24 hours):\n\n"
                ."{$url}\n\n"
                ."If you did not sign up, you can safely ignore this email.\n\n"
                ."Best regards,\nCacheBuilder (cachebuilder.de)";
        } else {
            $subject = 'CacheBuilder – Bitte bestätige deine E-Mail-Adresse';
            $body = "Hallo {$user->name},\n\n"
                ."bitte bestätige deine E-Mail-Adresse für CacheBuilder über folgenden Link (24 Stunden gültig):\n\n"
                ."{$url}\n\n"
                ."Falls du dich nicht registriert hast, kannst du diese E-Mail einfach ignorieren.\n\n"
                ."Viele Grüße,\nCacheBuilder (cachebuilder.de)";
        }

        self::sendPlainMail($user->email, $subject, $body);
    }

    public static function sendPasswordResetEmail(User $user, string $token, string $locale = 'de'): void
    {
        $baseUrl = rtrim((string) config('app.url', 'https://cachebuilder.de'), '/');
        $url = $baseUrl.'/reset-password?'.http_build_query([
            'email' => $user->email,
            'token' => $token,
        ]);

        if ($locale === 'en') {
            $subject = 'CacheBuilder – Reset your password';
            $body = "Hello {$user->name},\n\n"
                ."We received a request to reset your CacheBuilder password. Open this link within 60 minutes to choose a new password:\n\n"
                ."{$url}\n\n"
                ."If you did not request this, you can safely ignore this email.\n\n"
                ."Best regards,\nCacheBuilder (cachebuilder.de)";
        } else {
            $subject = 'CacheBuilder – Passwort zurücksetzen';
            $body = "Hallo {$user->name},\n\n"
                ."du hast eine Anfrage zum Zurücksetzen deines Passworts gestellt. Öffne diesen Link innerhalb von 60 Minuten, um ein neues Passwort zu vergeben:\n\n"
                ."{$url}\n\n"
                ."Falls du diese Anfrage nicht gestellt hast, kannst du diese E-Mail einfach ignorieren.\n\n"
                ."Viele Grüße,\nCacheBuilder (cachebuilder.de)";
        }

        self::sendPlainMail($user->email, $subject, $body);
    }

    public static function sendFailedLoginAlertEmail(
        User $user,
        int $attempts,
        string $ipAddress,
        string $locale = 'de'
    ): void {
        $timestamp = now()->toDateTimeString();

        if ($locale === 'en') {
            $subject = 'CacheBuilder – Security Alert: Multiple Failed Sign-In Attempts';
            $body = "Hello {$user->name},\n\n"
                ."We detected {$attempts} consecutive failed sign-in attempts for your CacheBuilder account ({$user->email}).\n\n"
                ."Time: {$timestamp}\n"
                ."IP address: {$ipAddress}\n\n"
                ."If this was you, you can ignore this message (the counter resets on your next successful sign-in).\n"
                ."If this was NOT you, we strongly recommend changing your password immediately or using \"Forgot password?\" on https://cachebuilder.de/login.\n\n"
                ."Best regards,\nCacheBuilder Security (cachebuilder.de)";
        } else {
            $subject = 'CacheBuilder – Sicherheitswarnung: Mehrere fehlgeschlagene Anmeldeversuche';
            $body = "Hallo {$user->name},\n\n"
                ."für dein CacheBuilder-Konto ({$user->email}) wurden {$attempts} fehlgeschlagene Anmeldeversuche in Folge festgestellt.\n\n"
                ."Zeitpunkt: {$timestamp}\n"
                ."IP-Adresse: {$ipAddress}\n\n"
                ."Falls du dich selbst vertippt hast, kannst du diese Warnung ignorieren (der Zähler wird bei der nächsten erfolgreichen Anmeldung zurückgesetzt).\n"
                ."Falls du das NICHT warst, ändere bitte umgehend dein Passwort oder nutze „Passwort vergessen?“ auf https://cachebuilder.de/login.\n\n"
                ."Viele Grüße,\nCacheBuilder Sicherheit (cachebuilder.de)";
        }

        self::sendPlainMail($user->email, $subject, $body);
    }
}
