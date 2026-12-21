<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AppSetting;
use App\Models\User;
use App\Support\DynamicMailService;
use App\Support\PowCaptchaService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;

class AuthController extends Controller
{
    public function captchaChallenge(): JsonResponse
    {
        return response()->json(PowCaptchaService::createChallenge());
    }

    public function register(Request $request): JsonResponse
    {
        if (! AppSetting::isRegistrationEnabled()) {
            return response()->json([
                'message' => 'Die öffentliche Registrierung ist derzeit deaktiviert.',
            ], 403);
        }

        // Unsichtbares Honeypot-Feld gegen einfache Bots
        if (filled($request->input('website'))) {
            return response()->json([
                'message' => 'Spam-Schutz ausgelöst. Bitte versuche es erneut.',
            ], 422);
        }

        // Self-Hosted Proof-of-Work Captcha (Variante 1)
        if (PowCaptchaService::isRequired()) {
            $captcha = $request->input('captcha');
            if (! PowCaptchaService::verifySolution(is_array($captcha) ? $captcha : null)) {
                return response()->json([
                    'message' => 'Bitte bestätige zuerst die Sicherheitsprüfung.',
                    'code' => 'captcha_invalid',
                ], 422);
            }
        }

        $data = $request->validate(
            [
                'name' => ['required', 'string', 'max:120'],
                'email' => ['required', 'email', 'max:190', 'unique:users,email'],
                'password' => ['required', 'string', 'min:8', 'confirmed'],
                'locale' => ['nullable', 'string', 'in:de,en'],
            ],
            [
                'name.required' => 'Bitte gib einen Namen an.',
                'name.max' => 'Der Name darf höchstens 120 Zeichen lang sein.',
                'email.required' => 'Bitte gib eine E-Mail-Adresse an.',
                'email.email' => 'Bitte gib eine gültige E-Mail-Adresse an.',
                'email.unique' => 'Diese E-Mail-Adresse ist bereits registriert.',
                'password.required' => 'Bitte gib ein Passwort an.',
                'password.min' => 'Das Passwort muss mindestens 8 Zeichen lang sein.',
                'password.confirmed' => 'Die Passwort-Bestätigung stimmt nicht überein.',
            ]
        );

        $locale = ($data['locale'] ?? 'de') === 'en' ? 'en' : 'de';
        $requireVerification = DynamicMailService::isVerificationRequired();

        $user = User::create([
            'name' => $data['name'],
            'email' => strtolower($data['email']),
            'password' => $data['password'],
            'email_verified_at' => $requireVerification ? null : now(),
        ]);

        if ($requireVerification) {
            try {
                DynamicMailService::sendVerificationEmail($user, $locale);
            } catch (\Throwable) {
                // Konto bleibt angelegt; Nutzer kann die Bestätigungs-Mail erneut anfordern
            }

            return response()->json([
                'requiresVerification' => true,
                'email' => $user->email,
                'message' => $locale === 'en'
                    ? 'Please check your inbox and confirm your email address.'
                    : 'Bitte prüfe dein E-Mail-Postfach und bestätige deine Adresse.',
            ], 201);
        }

        $token = $user->createToken('web')->plainTextToken;

        return response()->json([
            'user' => $user->toFrontendArray(),
            'token' => $token,
        ], 201);
    }

    public function login(Request $request): JsonResponse
    {
        $data = $request->validate(
            [
                'email' => ['required', 'email'],
                'password' => ['required', 'string'],
            ],
            [
                'email.required' => 'Bitte gib eine E-Mail-Adresse an.',
                'email.email' => 'Bitte gib eine gültige E-Mail-Adresse an.',
                'password.required' => 'Bitte gib dein Passwort an.',
            ]
        );

        $user = User::where('email', strtolower($data['email']))->first();
        $locale = ($request->input('locale', 'de')) === 'en' ? 'en' : 'de';

        if (! $user || ! Hash::check($data['password'], $user->password)) {
            if ($user) {
                $attempts = (int) ($user->failed_login_attempts ?? 0) + 1;
                $user->failed_login_attempts = $attempts;
                $user->last_failed_login_at = now();
                $user->save();

                if (! $user->is_blocked && $attempts > 0 && ($attempts % 5 === 0)) {
                    try {
                        DynamicMailService::sendFailedLoginAlertEmail(
                            $user,
                            $attempts,
                            (string) $request->ip(),
                            $locale
                        );
                    } catch (\Throwable) {
                        // Mailfehler dürfen den Login-Flow niemals blockieren
                    }
                }
            }

            return response()->json([
                'message' => 'E-Mail oder Passwort ist falsch.',
            ], 422);
        }

        if ($user->is_blocked) {
            return response()->json([
                'message' => 'Dieses Konto wurde von einem Administrator gesperrt.',
            ], 403);
        }

        if (DynamicMailService::isVerificationRequired() && ! $user->email_verified_at && ! $user->isAdmin()) {
            return response()->json([
                'message' => 'Bitte bestätige zuerst deine E-Mail-Adresse über den Link in deinem Postfach.',
                'code' => 'email_not_verified',
                'email' => $user->email,
            ], 403);
        }

        if ((int) ($user->failed_login_attempts ?? 0) > 0) {
            $user->failed_login_attempts = 0;
            $user->last_failed_login_at = null;
            $user->save();
        }

        $token = $user->createToken('web')->plainTextToken;

        return response()->json([
            'user' => $user->toFrontendArray(),
            'token' => $token,
        ]);
    }

    public function logout(Request $request): Response
    {
        $request->user()?->currentAccessToken()?->delete();

        return response()->noContent();
    }

    public function me(Request $request): JsonResponse
    {
        $user = $request->user();

        if ($user->is_blocked) {
            $user->tokens()->delete();

            return response()->json([
                'message' => 'Dieses Konto wurde gesperrt.',
            ], 403);
        }

        return response()->json([
            'user' => $user->toFrontendArray(),
        ]);
    }

    public function verifyEmail(Request $request): JsonResponse
    {
        $data = $request->validate([
            'id' => ['required', 'integer'],
            'hash' => ['required', 'string'],
            'expires' => ['required', 'integer'],
            'signature' => ['required', 'string'],
        ]);

        $user = User::find((int) $data['id']);
        if (! $user || ! DynamicMailService::verifySignedParams(
            $user,
            (string) $data['hash'],
            (int) $data['expires'],
            (string) $data['signature']
        )) {
            return response()->json([
                'ok' => false,
                'message' => 'Der Bestätigungslink ist ungültig oder abgelaufen.',
            ], 422);
        }

        if (! $user->email_verified_at) {
            $user->email_verified_at = now();
            $user->save();
        }

        return response()->json([
            'ok' => true,
            'message' => 'E-Mail-Adresse erfolgreich bestätigt! Du kannst dich jetzt anmelden.',
        ]);
    }

    public function resendVerification(Request $request): JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
            'locale' => ['nullable', 'string', 'in:de,en'],
        ]);

        $locale = ($data['locale'] ?? 'de') === 'en' ? 'en' : 'de';
        $user = User::where('email', strtolower($data['email']))->first();

        if ($user && ! $user->is_blocked && ! $user->email_verified_at) {
            try {
                DynamicMailService::sendVerificationEmail($user, $locale);
            } catch (\Throwable) {
                // Keine internen Mailfehler an anonyme Nutzer ausgeben
            }
        }

        return response()->json([
            'message' => $locale === 'en'
                ? 'If an unverified account exists for this email, we have sent a new verification link.'
                : 'Falls ein noch nicht bestätigtes Konto existiert, haben wir einen neuen Bestätigungslink gesendet.',
        ]);
    }

    public function forgotPassword(Request $request): JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
            'locale' => ['nullable', 'string', 'in:de,en'],
        ]);

        $locale = ($data['locale'] ?? 'de') === 'en' ? 'en' : 'de';
        $user = User::where('email', strtolower($data['email']))->first();

        if ($user && ! $user->is_blocked) {
            $token = bin2hex(random_bytes(32));
            DB::table('password_reset_tokens')->updateOrInsert(
                ['email' => $user->email],
                [
                    'token' => Hash::make($token),
                    'created_at' => now(),
                ]
            );

            try {
                DynamicMailService::sendPasswordResetEmail($user, $token, $locale);
            } catch (\Throwable) {
                // Keine internen Mailfehler nach außen leaken
            }
        }

        return response()->json([
            'message' => $locale === 'en'
                ? 'If an account exists for this email, we have sent a password reset link.'
                : 'Falls ein Konto mit dieser E-Mail-Adresse existiert, haben wir einen Link zum Zurücksetzen gesendet.',
        ]);
    }

    public function resetPassword(Request $request): JsonResponse
    {
        $data = $request->validate(
            [
                'email' => ['required', 'email'],
                'token' => ['required', 'string'],
                'password' => ['required', 'string', 'min:8', 'confirmed'],
            ],
            [
                'password.required' => 'Bitte gib ein neues Passwort an.',
                'password.min' => 'Das Passwort muss mindestens 8 Zeichen lang sein.',
                'password.confirmed' => 'Die Passwort-Bestätigung stimmt nicht überein.',
            ]
        );

        $email = strtolower($data['email']);
        $record = DB::table('password_reset_tokens')->where('email', $email)->first();

        if (! $record || ! $record->created_at || now()->diffInMinutes($record->created_at, true) > 60) {
            return response()->json([
                'message' => 'Der Reset-Link ist ungültig oder abgelaufen.',
            ], 422);
        }

        if (! Hash::check($data['token'], $record->token)) {
            return response()->json([
                'message' => 'Der Reset-Link ist ungültig oder abgelaufen.',
            ], 422);
        }

        $user = User::where('email', $email)->first();
        if (! $user || $user->is_blocked) {
            return response()->json([
                'message' => 'Konto nicht gefunden oder gesperrt.',
            ], 422);
        }

        $user->password = $data['password'];
        if (! $user->email_verified_at) {
            $user->email_verified_at = now();
        }
        $user->save();

        DB::table('password_reset_tokens')->where('email', $email)->delete();
        $user->tokens()->delete();

        return response()->json([
            'message' => 'Passwort wurde erfolgreich geändert. Du kannst dich jetzt anmelden.',
        ]);
    }

    public function updateProfile(Request $request): JsonResponse
    {
        $user = $request->user();

        $data = $request->validate(
            [
                'name' => ['required', 'string', 'max:120'],
                'email' => [
                    'required',
                    'email',
                    'max:190',
                    Rule::unique('users', 'email')->ignore($user->id),
                ],
                'currentPassword' => ['nullable', 'string'],
                'locale' => ['nullable', 'string', 'in:de,en'],
            ],
            [
                'name.required' => 'Bitte gib einen Benutzernamen an.',
                'name.max' => 'Der Benutzername darf höchstens 120 Zeichen lang sein.',
                'email.required' => 'Bitte gib eine E-Mail-Adresse an.',
                'email.email' => 'Bitte gib eine gültige E-Mail-Adresse an.',
                'email.unique' => 'Diese E-Mail-Adresse wird bereits verwendet.',
            ]
        );

        $locale = ($data['locale'] ?? 'de') === 'en' ? 'en' : 'de';
        $newEmail = strtolower($data['email']);
        $emailChanged = $newEmail !== strtolower((string) $user->email);
        $verificationSent = false;

        if ($emailChanged) {
            if (empty($data['currentPassword']) || ! Hash::check((string) $data['currentPassword'], $user->password)) {
                return response()->json([
                    'message' => 'Bitte gib zur Änderung der E-Mail-Adresse dein aktuelles Passwort korrekt ein.',
                ], 422);
            }

            // Admin verliert bei E-Mail-Wechsel niemals seine Admin-Rechte
            if ($user->isSuperAdmin()) {
                $user->is_admin = true;
            }

            $user->email = $newEmail;

            if (DynamicMailService::isVerificationRequired() && ! $user->isAdmin()) {
                $user->email_verified_at = null;
                $verificationSent = true;
            }
        }

        $user->name = $data['name'];
        $user->save();

        if ($verificationSent) {
            try {
                DynamicMailService::sendVerificationEmail($user, $locale);
            } catch (\Throwable) {
                // Mailfehler blockieren die Änderung nicht
            }
        }

        return response()->json([
            'user' => $user->toFrontendArray(),
            'emailChanged' => $emailChanged,
            'verificationSent' => $verificationSent,
        ]);
    }

    public function updatePassword(Request $request): JsonResponse
    {
        $user = $request->user();

        $data = $request->validate(
            [
                'currentPassword' => ['required', 'string'],
                'password' => ['required', 'string', 'min:8', 'confirmed'],
            ],
            [
                'currentPassword.required' => 'Bitte gib dein aktuelles Passwort ein.',
                'password.required' => 'Bitte gib ein neues Passwort ein.',
                'password.min' => 'Das neue Passwort muss mindestens 8 Zeichen lang sein.',
                'password.confirmed' => 'Die Passwort-Bestätigung stimmt nicht überein.',
            ]
        );

        if (! Hash::check($data['currentPassword'], $user->password)) {
            return response()->json([
                'message' => 'Das aktuelle Passwort ist falsch.',
            ], 422);
        }

        $user->password = $data['password'];
        $user->failed_login_attempts = 0;
        $user->last_failed_login_at = null;
        $user->save();

        // Alle anderen Login-Sitzungen abmelden, aktuelle behalten
        $currentTokenId = $user->currentAccessToken()?->id;
        $user->tokens()
            ->when($currentTokenId, fn ($q) => $q->where('id', '!=', $currentTokenId))
            ->delete();

        return response()->json([
            'message' => 'Passwort wurde erfolgreich geändert. Andere Sitzungen wurden abgemeldet.',
        ]);
    }

    public function deleteAccount(Request $request): JsonResponse|Response
    {
        $user = $request->user();

        if ($user->isSuperAdmin()) {
            return response()->json([
                'message' => 'Das Haupt-Administratorkonto kann nicht selbst gelöscht werden.',
            ], 422);
        }

        $data = $request->validate(
            [
                'currentPassword' => ['required', 'string'],
            ],
            [
                'currentPassword.required' => 'Bitte bestätige die Löschung mit deinem aktuellen Passwort.',
            ]
        );

        if (! Hash::check($data['currentPassword'], $user->password)) {
            return response()->json([
                'message' => 'Das eingegebene Passwort ist falsch.',
            ], 422);
        }

        $games = $user->games()->get();
        foreach ($games as $game) {
            Storage::disk('public')->deleteDirectory("games/{$game->id}");
        }

        $user->tokens()->delete();
        $user->delete();

        return response()->noContent();
    }
}
