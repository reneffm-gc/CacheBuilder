<?php

use App\Support\SeoHtmlRenderer;
use Illuminate\Cookie\Middleware\AddQueuedCookiesToResponse;
use Illuminate\Cookie\Middleware\EncryptCookies;
use Illuminate\Foundation\Http\Middleware\ValidateCsrfToken;
use Illuminate\Http\Request;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\Support\Facades\Route;
use Illuminate\View\Middleware\ShareErrorsFromSession;

// SPA-Fallback für alle Frontend-Routen (/, /en, /login, /editor/..., /play/...)
// Zustandslose Bearer-Token-Auth via /api/*: keine Laravel-Session-/CSRF-Cookies setzen.
Route::get('/{any?}', function (Request $request) {
    $spaPath = public_path('app.html');
    if (file_exists($spaPath)) {
        $html = file_get_contents($spaPath);
        if ($html !== false) {
            $locale = ($request->is('en') || $request->is('en/*') || $request->query('lang') === 'en')
                ? 'en'
                : 'de';

            return response(SeoHtmlRenderer::render($html, $locale), 200, [
                'Content-Type' => 'text/html; charset=UTF-8',
            ]);
        }

        return response()->file($spaPath, ['Content-Type' => 'text/html; charset=UTF-8']);
    }

    return response(
        '<!doctype html><html lang="de"><head><meta charset="utf-8"><title>CacheBuilder</title></head>'
        .'<body style="font-family:system-ui,sans-serif;padding:2rem;">'
        .'<h1>CacheBuilder API läuft</h1>'
        .'<p>Bitte das Frontend bauen und nach <code>backend/public/</code> ausrollen (<code>deploy/deploy.sh</code>).</p>'
        .'</body></html>',
        200,
        ['Content-Type' => 'text/html; charset=UTF-8']
    );
})->where('any', '^(?!api|storage|up).*$')
    ->withoutMiddleware([
        EncryptCookies::class,
        AddQueuedCookiesToResponse::class,
        StartSession::class,
        ShareErrorsFromSession::class,
        ValidateCsrfToken::class,
    ]);
