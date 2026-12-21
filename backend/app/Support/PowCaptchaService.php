<?php

namespace App\Support;

use Illuminate\Support\Facades\Cache;

class PowCaptchaService
{
    public const DEFAULT_MAX_NUMBER = 50000;
    public const CHALLENGE_TTL_SECONDS = 600;

    public static function isRequired(): bool
    {
        return (bool) config('cachebuilder.captcha_enabled', true);
    }

    public static function createChallenge(int $maxNumber = self::DEFAULT_MAX_NUMBER): array
    {
        $max = max(1000, min(250000, $maxNumber));
        $salt = bin2hex(random_bytes(16));
        $secret = random_int(max(100, (int) ($max * 0.15)), $max);
        $challenge = hash('sha256', $salt.$secret);
        $expires = time() + self::CHALLENGE_TTL_SECONDS;
        $signature = self::sign($challenge, $salt, $expires, $max);

        return [
            'algorithm' => 'SHA-256',
            'challenge' => $challenge,
            'salt' => $salt,
            'maxNumber' => $max,
            'expires' => $expires,
            'signature' => $signature,
        ];
    }

    public static function verifySolution(?array $payload): bool
    {
        if (! is_array($payload)) {
            return false;
        }

        $challenge = isset($payload['challenge']) ? (string) $payload['challenge'] : '';
        $salt = isset($payload['salt']) ? (string) $payload['salt'] : '';
        $number = $payload['number'] ?? null;
        $expires = isset($payload['expires']) ? (int) $payload['expires'] : 0;
        $signature = isset($payload['signature']) ? (string) $payload['signature'] : '';
        $maxNumber = isset($payload['maxNumber']) ? (int) $payload['maxNumber'] : self::DEFAULT_MAX_NUMBER;

        if ($challenge === '' || $salt === '' || $signature === '' || ! is_numeric($number)) {
            return false;
        }

        if ($expires < time()) {
            return false;
        }

        $intNumber = (int) $number;
        if ($intNumber < 0 || $intNumber > $maxNumber) {
            return false;
        }

        $expectedSignature = self::sign($challenge, $salt, $expires, $maxNumber);
        if (! hash_equals($expectedSignature, $signature)) {
            return false;
        }

        $computedChallenge = hash('sha256', $salt.(string) $intNumber);
        if (! hash_equals($challenge, $computedChallenge)) {
            return false;
        }

        // Einmalige Verwendung erzwingen (Replay-Schutz)
        return Cache::add("pow_used:{$challenge}", true, self::CHALLENGE_TTL_SECONDS);
    }

    private static function sign(string $challenge, string $salt, int $expires, int $maxNumber): string
    {
        return hash_hmac(
            'sha256',
            "{$challenge}|{$salt}|{$expires}|{$maxNumber}",
            (string) config('app.key')
        );
    }
}
