<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Game;
use App\Models\User;
use App\Support\UserAgentParser;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

class AnalyticsController extends Controller
{
    public function recordVisit(Request $request): Response
    {
        $validated = $request->validate([
            'path' => ['required', 'string', 'max:200'],
            'referrer' => ['nullable', 'string', 'max:500'],
        ]);

        // Admin-Opt-out-Cookie: eigene Aufrufe nicht mitzählen
        if ($request->cookies->get('cb_ignore_analytics') === '1') {
            return response()->noContent();
        }

        $ua = (string) $request->userAgent();
        if (UserAgentParser::isBot($ua)) {
            return response()->noContent();
        }

        $today = Carbon::today()->toDateString();
        $path = UserAgentParser::normalizePath($validated['path']);
        $parsed = UserAgentParser::parse($ua);
        $country = UserAgentParser::detectCountry($request);

        $visitorHash = hash_hmac(
            'sha256',
            $today.'|'.($request->ip() ?? '').'|'.$ua,
            (string) config('app.key', 'cachebuilder')
        );

        $isNewVisitor = DB::table('site_daily_visitors')->insertOrIgnore([
            'visit_date' => $today,
            'visitor_hash' => $visitorHash,
        ]) > 0;

        if ($isNewVisitor) {
            DB::table('site_daily_visitors')
                ->where('visit_date', '<', Carbon::today()->subDays(2)->toDateString())
                ->delete();
        }

        $visitorInc = $isNewVisitor ? 1 : 0;

        // Tages-Gesamtzähler atomar erhöhen
        $insertedDaily = DB::table('site_daily_stats')->insertOrIgnore([
            'visit_date' => $today,
            'pageviews' => 1,
            'unique_visitors' => $visitorInc,
        ]);

        if ($insertedDaily === 0) {
            DB::table('site_daily_stats')
                ->where('visit_date', $today)
                ->update([
                    'pageviews' => DB::raw('pageviews + 1'),
                    'unique_visitors' => DB::raw('unique_visitors + '.$visitorInc),
                ]);
        }

        $dimensions = [
            'path' => $path,
            'country' => $country,
            'browser' => $parsed['browser'],
            'os' => $parsed['os'],
            'device' => $parsed['device'],
        ];

        if ($request->exists('referrer')) {
            $referrer = UserAgentParser::normalizeReferrer($validated['referrer'] ?? null, $request->getHost());
            if ($referrer !== null) {
                $dimensions['referrer'] = $referrer;
            }
        }

        foreach ($dimensions as $dimension => $value) {
            $insertedDim = DB::table('site_dimension_stats')->insertOrIgnore([
                'visit_date' => $today,
                'dimension' => $dimension,
                'value' => $value,
                'pageviews' => 1,
                'unique_visitors' => $visitorInc,
            ]);

            if ($insertedDim === 0) {
                DB::table('site_dimension_stats')
                    ->where('visit_date', $today)
                    ->where('dimension', $dimension)
                    ->where('value', $value)
                    ->update([
                        'pageviews' => DB::raw('pageviews + 1'),
                        'unique_visitors' => DB::raw('unique_visitors + '.$visitorInc),
                    ]);
            }
        }

        return response()->noContent();
    }

    public function summary(Request $request): JsonResponse
    {
        if (! $request->user() || ! $request->user()->isAdmin()) {
            return response()->json([
                'message' => 'Nur Administratoren dürfen Statistiken einsehen.',
            ], 403);
        }

        $requestedDays = (int) $request->query('days', 30);
        $days = in_array($requestedDays, [7, 14, 30, 90], true) ? $requestedDays : 30;

        $today = Carbon::today();
        $todayStr = $today->toDateString();
        $last7Str = $today->copy()->subDays(6)->toDateString();
        $last30Str = $today->copy()->subDays(29)->toDateString();
        $rangeStartStr = $today->copy()->subDays($days - 1)->toDateString();

        $sumRange = static function (?string $since = null): array {
            $query = DB::table('site_daily_stats');
            if ($since !== null) {
                $query->where('visit_date', '>=', $since);
            }
            $row = $query
                ->selectRaw('COALESCE(SUM(pageviews), 0) as pageviews, COALESCE(SUM(unique_visitors), 0) as visitors')
                ->first();

            return [
                'pageviews' => (int) ($row->pageviews ?? 0),
                'visitors' => (int) ($row->visitors ?? 0),
            ];
        };

        $todayRow = DB::table('site_daily_stats')->where('visit_date', $todayStr)->first();

        $chartDays = min($days, 30);
        $chartStart = $today->copy()->subDays($chartDays - 1);
        $dailyRows = DB::table('site_daily_stats')
            ->where('visit_date', '>=', $chartStart->toDateString())
            ->get()
            ->keyBy('visit_date');

        $daily = [];
        for ($i = 0; $i < $chartDays; $i++) {
            $date = $chartStart->copy()->addDays($i)->toDateString();
            $row = $dailyRows->get($date);
            $daily[] = [
                'date' => $date,
                'pageviews' => (int) ($row->pageviews ?? 0),
                'visitors' => (int) ($row->unique_visitors ?? 0),
            ];
        }

        $loadBreakdown = static function (string $dimension, int $limit, bool $orderByPageviews = false) use ($rangeStartStr): array {
            $query = DB::table('site_dimension_stats')
                ->where('dimension', $dimension)
                ->where('visit_date', '>=', $rangeStartStr)
                ->groupBy('value')
                ->selectRaw('value, SUM(pageviews) as pageviews, SUM(unique_visitors) as visitors');

            if ($orderByPageviews) {
                $query->orderByDesc('pageviews')->orderByDesc('visitors');
            } else {
                $query->orderByDesc('visitors')->orderByDesc('pageviews');
            }

            return $query
                ->limit($limit)
                ->get()
                ->map(static fn (object $r): array => [
                    'value' => (string) $r->value,
                    'pageviews' => (int) $r->pageviews,
                    'visitors' => (int) $r->visitors,
                ])
                ->values()
                ->all();
        };

        return response()->json([
            'days' => $days,
            'overview' => [
                'today' => [
                    'pageviews' => (int) ($todayRow->pageviews ?? 0),
                    'visitors' => (int) ($todayRow->unique_visitors ?? 0),
                ],
                'last7Days' => $sumRange($last7Str),
                'last30Days' => $sumRange($last30Str),
                'total' => $sumRange(null),
            ],
            'daily' => $daily,
            'platform' => [
                'usersCount' => User::count(),
                'gamesCount' => Game::count(),
                'publishedGamesCount' => Game::where('status', 'published')->count(),
                'totalPlayStarts' => (int) Game::sum('starts_count'),
                'totalPlayCompletions' => (int) Game::sum('completions_count'),
            ],
            'breakdowns' => [
                'devices' => $loadBreakdown('device', 10),
                'browsers' => $loadBreakdown('browser', 10),
                'operatingSystems' => $loadBreakdown('os', 10),
                'countries' => $loadBreakdown('country', 12),
                'topPages' => $loadBreakdown('path', 12, true),
                'referrers' => $loadBreakdown('referrer', 12),
            ],
        ]);
    }
}
