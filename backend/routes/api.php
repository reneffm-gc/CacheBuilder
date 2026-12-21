<?php

use App\Http\Controllers\Api\AdminUserController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\GameController;
use App\Http\Controllers\Api\MediaController;
use App\Http\Controllers\Api\PlayController;
use App\Http\Controllers\Api\SettingsController;
use Illuminate\Support\Facades\Route;

// Öffentliche Auth-Endpunkte (Selbstregistrierung & Login für Cache-Owner)
Route::post('/auth/register', [AuthController::class, 'register']);
Route::post('/auth/login', [AuthController::class, 'login']);
Route::get('/settings/public', [SettingsController::class, 'publicSettings']);

// Öffentlicher Player-Endpunkt (Spieler brauchen kein Konto)
Route::get('/play/{slugOrId}', [PlayController::class, 'show']);
Route::post('/play/{slugOrId}/events', [PlayController::class, 'recordEvent']);

// Geschützte Owner-Endpunkte (Laravel Sanctum)
Route::middleware('auth:sanctum')->group(function () {
    Route::post('/auth/logout', [AuthController::class, 'logout']);
    Route::get('/auth/me', [AuthController::class, 'me']);

    Route::get('/games', [GameController::class, 'index']);
    Route::post('/games', [GameController::class, 'store']);
    Route::get('/games/{id}', [GameController::class, 'show']);
    Route::put('/games/{id}', [GameController::class, 'update']);
    Route::delete('/games/{id}', [GameController::class, 'destroy']);

    Route::post('/games/{gameId}/media', [MediaController::class, 'store']);
    Route::delete('/games/{gameId}/media/{mediaId}', [MediaController::class, 'destroy']);

    Route::put('/admin/settings', [SettingsController::class, 'updateAdminSettings']);
    Route::get('/admin/users', [AdminUserController::class, 'index']);
    Route::post('/admin/users', [AdminUserController::class, 'store']);
    Route::put('/admin/users/{id}', [AdminUserController::class, 'update']);
    Route::delete('/admin/users/{id}', [AdminUserController::class, 'destroy']);
});
