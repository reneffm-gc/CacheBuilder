<?php

namespace App\Providers;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        //
    }

    public function boot(): void
    {
        if (config('database.default') === 'sqlite') {
            try {
                $pdo = DB::connection()->getPdo();
                $pdo->exec('PRAGMA busy_timeout = 5000;');
                $pdo->exec('PRAGMA foreign_keys = ON;');
                if (config('database.connections.sqlite.database') !== ':memory:') {
                    $pdo->exec('PRAGMA journal_mode = WAL;');
                    $pdo->exec('PRAGMA synchronous = NORMAL;');
                }
            } catch (\Throwable) {
                // Z. B. während composer/artisan-Befehlen, bevor die SQLite-Datei existiert
            }
        }
    }
}
