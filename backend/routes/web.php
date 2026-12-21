<?php

use Illuminate\Support\Facades\Route;

// SPA-Fallback für alle Frontend-Routen (/, /login, /editor/..., /play/...)
Route::get('/{any?}', function () {
    $spaPath = public_path('app.html');
    if (file_exists($spaPath)) {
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
})->where('any', '^(?!api|storage|up).*$');
