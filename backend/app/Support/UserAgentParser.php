<?php

namespace App\Support;

use Illuminate\Http\Request;

class UserAgentParser
{
    private const BOT_PATTERN = '/(bot|crawl|spider|slurp|curl|wget|python-requests|python-urllib|go-http-client|headlesschrome|lighthouse|uptimerobot|pingdom|facebookexternalhit|whatsapp|twitterbot|discordbot|linkedinbot|bingpreview|bytespider|ahrefs|semrush|duckduckbot|yandex|baidu|ia_archiver)/i';

    private const LANGUAGE_COUNTRY_MAP = [
        'de' => 'DE',
        'fr' => 'FR',
        'nl' => 'NL',
        'pl' => 'PL',
        'it' => 'IT',
        'es' => 'ES',
        'cs' => 'CZ',
        'da' => 'DK',
        'sv' => 'SE',
        'nb' => 'NO',
        'nn' => 'NO',
        'no' => 'NO',
        'fi' => 'FI',
        'pt' => 'PT',
        'hu' => 'HU',
        'sk' => 'SK',
        'hr' => 'HR',
        'sl' => 'SI',
        'ro' => 'RO',
        'bg' => 'BG',
        'el' => 'GR',
        'tr' => 'TR',
        'uk' => 'UA',
        'ja' => 'JP',
        'ko' => 'KR',
    ];

    public static function isBot(?string $userAgent): bool
    {
        $ua = trim((string) $userAgent);
        if ($ua === '') {
            return true;
        }

        return (bool) preg_match(self::BOT_PATTERN, $ua);
    }

    /**
     * @return array{browser: string, os: string, device: string}
     */
    public static function parse(?string $userAgent): array
    {
        $ua = (string) $userAgent;
        $lower = strtolower($ua);

        // Gerätetyp
        $isAndroid = str_contains($lower, 'android');
        if (
            preg_match('/ipad|tablet|playbook|silk/i', $ua)
            || ($isAndroid && ! str_contains($lower, 'mobile'))
        ) {
            $device = 'tablet';
        } elseif (preg_match('/iphone|ipod|android|mobile|windows phone|blackberry|opera mini/i', $ua)) {
            $device = 'mobile';
        } else {
            $device = 'desktop';
        }

        // Betriebssystem (Reihenfolge wichtig: iOS vor macOS, Android vor Linux)
        if (preg_match('/iphone|ipad|ipod|cpu iphone os|cpu os/i', $ua)) {
            $os = 'iOS';
        } elseif ($isAndroid) {
            $os = 'Android';
        } elseif (str_contains($lower, 'windows')) {
            $os = 'Windows';
        } elseif (preg_match('/\bcros\b/i', $ua)) {
            $os = 'ChromeOS';
        } elseif (preg_match('/macintosh|mac os x/i', $ua)) {
            $os = 'macOS';
        } elseif (str_contains($lower, 'linux')) {
            $os = 'Linux';
        } else {
            $os = 'Other';
        }

        // Browser (Reihenfolge wichtig: Edge/Opera/Samsung vor Chrome vor Safari)
        if (preg_match('/edg\/|edga\/|edgios\/|edge\//i', $ua)) {
            $browser = 'Edge';
        } elseif (preg_match('/opr\/|opera/i', $ua)) {
            $browser = 'Opera';
        } elseif (str_contains($lower, 'samsungbrowser')) {
            $browser = 'Samsung Internet';
        } elseif (preg_match('/firefox\/|fxios\//i', $ua)) {
            $browser = 'Firefox';
        } elseif (preg_match('/chrome\/|crios\//i', $ua)) {
            $browser = 'Chrome';
        } elseif (str_contains($lower, 'safari/')) {
            $browser = 'Safari';
        } else {
            $browser = 'Other';
        }

        return [
            'browser' => $browser,
            'os' => $os,
            'device' => $device,
        ];
    }

    public static function detectCountry(Request $request): string
    {
        $candidates = [
            $request->header('CF-IPCountry'),
            $request->header('X-Country-Code'),
            $request->header('X-GeoIP-Country'),
            $request->server('GEOIP_COUNTRY_CODE'),
            $request->server('MM_COUNTRY_CODE'),
        ];

        foreach ($candidates as $candidate) {
            $code = strtoupper(trim((string) $candidate));
            if (preg_match('/^[A-Z]{2}$/', $code) && ! in_array($code, ['XX', 'T1', 'A1', 'A2'], true)) {
                return $code;
            }
        }

        // Fallback: Region/Sprache aus Accept-Language (keine IP-Lookups an Drittanbieter)
        $acceptLang = trim((string) $request->header('Accept-Language', ''));
        if ($acceptLang !== '') {
            $parts = explode(',', $acceptLang);
            foreach ($parts as $part) {
                $tag = trim(explode(';', $part)[0]);
                if (preg_match('/^[a-z]{2,3}[-_]([a-z]{2})\b/i', $tag, $m)) {
                    return strtoupper($m[1]);
                }
            }
            $primaryTag = trim(explode(';', $parts[0])[0]);
            $lang = strtolower(substr($primaryTag, 0, 2));
            if (isset(self::LANGUAGE_COUNTRY_MAP[$lang])) {
                return self::LANGUAGE_COUNTRY_MAP[$lang];
            }
        }

        return 'UNKNOWN';
    }

    public static function normalizePath(?string $raw): string
    {
        $parsedPath = parse_url((string) $raw, PHP_URL_PATH);
        $path = is_string($parsedPath) && $parsedPath !== '' ? $parsedPath : '/';

        if (! str_starts_with($path, '/')) {
            $path = '/'.$path;
        }

        $path = preg_replace('#/+#', '/', $path) ?? '/';

        if (str_starts_with($path, '/editor/')) {
            $path = '/editor';
        }

        if ($path !== '/') {
            $path = rtrim($path, '/');
        }

        return substr($path ?: '/', 0, 100);
    }

    public static function normalizeReferrer(?string $raw, ?string $ownHost = null): ?string
    {
        $trimmed = trim((string) $raw);
        if ($trimmed === '') {
            return 'DIRECT';
        }

        $parsedHost = parse_url($trimmed, PHP_URL_HOST);
        if (! is_string($parsedHost) || $parsedHost === '') {
            $parsedHost = parse_url('https://'.$trimmed, PHP_URL_HOST);
        }

        if (! is_string($parsedHost) || $parsedHost === '') {
            return null;
        }

        $host = strtolower(trim($parsedHost));
        $host = preg_replace('/^www\./', '', $host) ?? $host;

        if ($ownHost !== null && trim($ownHost) !== '') {
            $normalizedOwn = strtolower(trim($ownHost));
            $normalizedOwn = preg_replace('/:\d+$/', '', $normalizedOwn) ?? $normalizedOwn;
            $normalizedOwn = preg_replace('/^www\./', '', $normalizedOwn) ?? $normalizedOwn;
            if ($normalizedOwn !== '' && $host === $normalizedOwn) {
                return null;
            }
        }

        if (! preg_match('/^[a-z0-9.-]+\.[a-z]{2,}$/', $host)) {
            return null;
        }

        return substr($host, 0, 100);
    }
}
