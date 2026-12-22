<?php

use App\Http\Controllers\Api\AdminMailController;
use App\Http\Controllers\Api\AdminUserController;
use App\Http\Controllers\Api\AnalyticsController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\BookingCalendarController;
use App\Http\Controllers\Api\GameController;
use App\Http\Controllers\Api\MediaController;
use App\Http\Controllers\Api\PlayController;
use App\Http\Controllers\Api\PublicBookingController;
use App\Http\Controllers\Api\SettingsController;
use Illuminate\Support\Facades\Route;

// Öffentliche Auth-Endpunkte (Selbstregistrierung & Login für Cache-Owner)
Route::get('/captcha/challenge', [AuthController::class, 'captchaChallenge'])->middleware('throttle:30,1');
Route::post('/auth/register', [AuthController::class, 'register'])->middleware('throttle:10,1');
Route::post('/auth/login', [AuthController::class, 'login'])->middleware('throttle:10,1');
Route::post('/auth/verify-email', [AuthController::class, 'verifyEmail'])->middleware('throttle:15,1');
Route::post('/auth/resend-verification', [AuthController::class, 'resendVerification'])->middleware('throttle:5,5');
Route::post('/auth/forgot-password', [AuthController::class, 'forgotPassword'])->middleware('throttle:5,5');
Route::post('/auth/reset-password', [AuthController::class, 'resetPassword'])->middleware('throttle:10,1');
Route::get('/settings/public', [SettingsController::class, 'publicSettings']);

// Öffentlicher Player-Endpunkt (Spieler brauchen kein Konto)
Route::get('/play/{slugOrId}', [PlayController::class, 'show']);
Route::post('/play/{slugOrId}/events', [PlayController::class, 'recordEvent'])->middleware('throttle:30,1');

// Öffentliche Cache-Terminkalender-Endpunkte (Spieler brauchen kein Konto)
Route::get('/book/{slug}', [PublicBookingController::class, 'show']);
Route::get('/book/{slug}/badge.svg', [PublicBookingController::class, 'badge']);
Route::post('/book/{slug}', [PublicBookingController::class, 'store'])->middleware('throttle:15,1');
Route::post('/book/{slug}/confirm', [PublicBookingController::class, 'confirm'])->middleware('throttle:20,1');
Route::get('/book/{slug}/manage/{manageToken}', [PublicBookingController::class, 'manage'])->middleware('throttle:30,1');
Route::post('/book/{slug}/cancel', [PublicBookingController::class, 'cancel'])->middleware('throttle:20,1');
Route::get('/book/{slug}/ics/{manageToken}', [PublicBookingController::class, 'ics'])->middleware('throttle:30,1');
Route::get('/book/{slug}/stage/{token}', [PublicBookingController::class, 'showStage'])->middleware('throttle:60,1');
Route::post('/book/{slug}/stage-lookup', [PublicBookingController::class, 'lookupStageByCode'])->middleware('throttle:30,1');

// Cookie-freie anonyme Reichweitenmessung
Route::post('/analytics/visit', [AnalyticsController::class, 'recordVisit'])->middleware('throttle:120,1');

// Geschützte Owner-Endpunkte (Laravel Sanctum)
Route::middleware('auth:sanctum')->group(function () {
    Route::post('/auth/logout', [AuthController::class, 'logout']);
    Route::get('/auth/me', [AuthController::class, 'me']);
    Route::put('/auth/profile', [AuthController::class, 'updateProfile']);
    Route::put('/auth/password', [AuthController::class, 'updatePassword']);
    Route::delete('/auth/account', [AuthController::class, 'deleteAccount']);

    Route::get('/games', [GameController::class, 'index']);
    Route::post('/games', [GameController::class, 'store']);
    Route::get('/games/{id}', [GameController::class, 'show']);
    Route::get('/games/{id}/completions', [GameController::class, 'completions']);
    Route::post('/games/{id}/beta-token', [GameController::class, 'rotateBetaToken']);
    Route::delete('/games/{id}/beta-token', [GameController::class, 'revokeBetaToken']);
    Route::put('/games/{id}', [GameController::class, 'update']);
    Route::delete('/games/{id}', [GameController::class, 'destroy']);

    Route::post('/games/{gameId}/media', [MediaController::class, 'store']);
    Route::delete('/games/{gameId}/media/{mediaId}', [MediaController::class, 'destroy']);

    // Cache-Terminkalender (Owner)
    Route::get('/calendars', [BookingCalendarController::class, 'index']);
    Route::post('/calendars', [BookingCalendarController::class, 'store']);
    Route::get('/calendars/{id}', [BookingCalendarController::class, 'show']);
    Route::put('/calendars/{id}', [BookingCalendarController::class, 'update']);
    Route::delete('/calendars/{id}', [BookingCalendarController::class, 'destroy']);
    Route::get('/calendars/{id}/bookings', [BookingCalendarController::class, 'bookings']);
    Route::post('/calendars/{id}/bookings/{bookingId}/cancel', [BookingCalendarController::class, 'cancelBooking']);
    Route::post('/calendars/{id}/maintenance-notify', [BookingCalendarController::class, 'maintenanceNotify']);
    Route::get('/calendars/{id}/media', [BookingCalendarController::class, 'listMedia']);
    Route::post('/calendars/{id}/media', [BookingCalendarController::class, 'uploadMedia']);
    Route::delete('/calendars/{id}/media/{mediaId}', [BookingCalendarController::class, 'deleteMedia']);
    Route::get('/calendars/{id}/stages', [BookingCalendarController::class, 'listStages']);
    Route::post('/calendars/{id}/stages', [BookingCalendarController::class, 'storeStage']);
    Route::put('/calendars/{id}/stages/{stageId}', [BookingCalendarController::class, 'updateStage']);
    Route::delete('/calendars/{id}/stages/{stageId}', [BookingCalendarController::class, 'deleteStage']);

    Route::put('/admin/settings', [SettingsController::class, 'updateAdminSettings']);
    Route::get('/admin/mail-settings', [AdminMailController::class, 'show']);
    Route::put('/admin/mail-settings', [AdminMailController::class, 'update']);
    Route::post('/admin/mail-settings/test', [AdminMailController::class, 'sendTest']);
    Route::get('/admin/users', [AdminUserController::class, 'index']);
    Route::post('/admin/users', [AdminUserController::class, 'store']);
    Route::put('/admin/users/{id}', [AdminUserController::class, 'update']);
    Route::delete('/admin/users/{id}', [AdminUserController::class, 'destroy']);
    Route::get('/admin/analytics', [AnalyticsController::class, 'summary']);
});
