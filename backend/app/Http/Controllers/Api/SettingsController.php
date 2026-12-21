<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AppSetting;
use App\Support\DynamicMailService;
use App\Support\PowCaptchaService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SettingsController extends Controller
{
    public function publicSettings(): JsonResponse
    {
        return response()->json([
            'registrationEnabled' => AppSetting::isRegistrationEnabled(),
            'captchaEnabled' => PowCaptchaService::isRequired(),
            'emailVerificationRequired' => DynamicMailService::isVerificationRequired(),
        ]);
    }

    public function updateAdminSettings(Request $request): JsonResponse
    {
        if (! $request->user()?->isAdmin()) {
            return response()->json([
                'message' => 'Nur Administratoren dürfen diese Einstellung ändern.',
            ], 403);
        }

        $data = $request->validate(
            [
                'registrationEnabled' => ['required', 'boolean'],
            ],
            [
                'registrationEnabled.required' => 'Bitte den Status für die Registrierung angeben.',
                'registrationEnabled.boolean' => 'Ungültiger Wert für die Registrierung.',
            ]
        );

        AppSetting::setBool(
            AppSetting::REGISTRATION_ENABLED_KEY,
            (bool) $data['registrationEnabled']
        );

        return response()->json([
            'registrationEnabled' => AppSetting::isRegistrationEnabled(),
        ]);
    }
}
