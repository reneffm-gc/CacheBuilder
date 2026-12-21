<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Support\DynamicMailService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AdminMailController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        if ($denied = $this->ensureAdmin($request)) {
            return $denied;
        }

        return response()->json(DynamicMailService::getConfigForAdmin());
    }

    public function update(Request $request): JsonResponse
    {
        if ($denied = $this->ensureAdmin($request)) {
            return $denied;
        }

        $data = $request->validate(
            [
                'mailer' => ['required', 'string', Rule::in(['smtp', 'log'])],
                'host' => ['nullable', 'string', 'max:255', 'required_if:mailer,smtp'],
                'port' => ['nullable', 'integer', 'min:1', 'max:65535'],
                'encryption' => ['nullable', 'string', Rule::in(['tls', 'ssl', ''])],
                'username' => ['nullable', 'string', 'max:255'],
                'password' => ['nullable', 'string', 'max:255'],
                'clearPassword' => ['nullable', 'boolean'],
                'fromAddress' => ['nullable', 'email', 'max:255'],
                'fromName' => ['nullable', 'string', 'max:120'],
                'requireEmailVerification' => ['nullable', 'boolean'],
            ],
            [
                'mailer.in' => 'Der Mailer muss „smtp“ oder „log“ sein.',
                'host.required_if' => 'Bitte gib einen SMTP-Host an.',
                'port.integer' => 'Der Port muss eine Zahl zwischen 1 und 65535 sein.',
                'encryption.in' => 'Ungültige Verschlüsselung (erlaubt: tls, ssl oder keine).',
                'fromAddress.email' => 'Bitte gib eine gültige Absender-E-Mail-Adresse an.',
            ]
        );

        $saved = DynamicMailService::saveConfig($data);

        return response()->json($saved);
    }

    public function sendTest(Request $request): JsonResponse
    {
        if ($denied = $this->ensureAdmin($request)) {
            return $denied;
        }

        $data = $request->validate(
            [
                'toEmail' => ['nullable', 'email', 'max:190'],
            ],
            [
                'toEmail.email' => 'Bitte gib eine gültige Empfänger-E-Mail-Adresse an.',
            ]
        );

        $to = ! empty($data['toEmail']) ? (string) $data['toEmail'] : (string) $request->user()->email;

        try {
            DynamicMailService::sendPlainMail(
                $to,
                'CacheBuilder – Test-E-Mail',
                "Hallo!\n\nDer Mailversand über CacheBuilder (cachebuilder.de) funktioniert einwandfrei.\n\nZeitpunkt: ".now()->toDateTimeString()
            );

            return response()->json([
                'ok' => true,
                'message' => "Test-E-Mail wurde erfolgreich an {$to} gesendet.",
            ]);
        } catch (\Throwable $e) {
            return response()->json([
                'ok' => false,
                'message' => 'Test-E-Mail fehlgeschlagen: '.$e->getMessage(),
            ], 422);
        }
    }

    private function ensureAdmin(Request $request): ?JsonResponse
    {
        $user = $request->user();
        if (! $user || ! $user->isAdmin() || $user->is_blocked) {
            return response()->json([
                'message' => 'Nur Administratoren dürfen Mailserver-Einstellungen ändern.',
            ], 403);
        }

        return null;
    }
}
