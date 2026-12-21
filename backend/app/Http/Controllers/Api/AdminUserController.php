<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Storage;

class AdminUserController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        if ($denied = $this->ensureAdmin($request)) {
            return $denied;
        }

        $users = User::withCount('games')
            ->orderBy('id')
            ->get()
            ->map(fn (User $u) => $u->toAdminArray())
            ->values();

        return response()->json($users);
    }

    public function store(Request $request): JsonResponse
    {
        if ($denied = $this->ensureAdmin($request)) {
            return $denied;
        }

        $data = $request->validate(
            [
                'name' => ['required', 'string', 'max:120'],
                'email' => ['required', 'email', 'max:190', 'unique:users,email'],
                'password' => ['required', 'string', 'min:8'],
                'isAdmin' => ['nullable', 'boolean'],
            ],
            [
                'name.required' => 'Bitte gib einen Namen an.',
                'name.max' => 'Der Name darf höchstens 120 Zeichen lang sein.',
                'email.required' => 'Bitte gib eine E-Mail-Adresse an.',
                'email.email' => 'Bitte gib eine gültige E-Mail-Adresse an.',
                'email.unique' => 'Diese E-Mail-Adresse ist bereits registriert.',
                'password.required' => 'Bitte gib ein Passwort an.',
                'password.min' => 'Das Passwort muss mindestens 8 Zeichen lang sein.',
            ]
        );

        $user = User::create([
            'name' => $data['name'],
            'email' => strtolower($data['email']),
            'password' => $data['password'],
            'email_verified_at' => now(),
            'is_admin' => (bool) ($data['isAdmin'] ?? false),
            'is_blocked' => false,
        ]);

        $user->games_count = 0;

        return response()->json($user->toAdminArray(), 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        if ($denied = $this->ensureAdmin($request)) {
            return $denied;
        }

        $target = User::find($id);
        if (! $target) {
            return response()->json(['message' => 'Benutzer nicht gefunden.'], 404);
        }

        $data = $request->validate(
            [
                'name' => ['sometimes', 'required', 'string', 'max:120'],
                'isAdmin' => ['sometimes', 'boolean'],
                'isBlocked' => ['sometimes', 'boolean'],
                'password' => ['nullable', 'string', 'min:8'],
            ],
            [
                'name.required' => 'Bitte gib einen Namen an.',
                'name.max' => 'Der Name darf höchstens 120 Zeichen lang sein.',
                'password.min' => 'Das Passwort muss mindestens 8 Zeichen lang sein.',
            ]
        );

        $actor = $request->user();

        if (array_key_exists('isBlocked', $data) && $data['isBlocked'] === true) {
            if ($target->id === $actor->id) {
                return response()->json([
                    'message' => 'Du kannst dein eigenes Konto nicht sperren.',
                ], 422);
            }
            if ($target->isSuperAdmin()) {
                return response()->json([
                    'message' => 'Der Haupt-Administrator kann nicht gesperrt werden.',
                ], 422);
            }
        }

        if (array_key_exists('isAdmin', $data) && $data['isAdmin'] === false) {
            if ($target->id === $actor->id) {
                return response()->json([
                    'message' => 'Du kannst dir selbst keine Admin-Rechte entziehen.',
                ], 422);
            }
            if ($target->isSuperAdmin()) {
                return response()->json([
                    'message' => 'Dem Haupt-Administrator können keine Admin-Rechte entzogen werden.',
                ], 422);
            }
        }

        if (array_key_exists('name', $data)) {
            $target->name = $data['name'];
        }

        if (array_key_exists('isAdmin', $data)) {
            $target->is_admin = (bool) $data['isAdmin'];
        }

        if (array_key_exists('isBlocked', $data)) {
            $blocked = (bool) $data['isBlocked'];
            $target->is_blocked = $blocked;
            $target->blocked_at = $blocked ? now() : null;
        }

        if (! empty($data['password'])) {
            $target->password = $data['password'];
        }

        $target->save();

        if ($target->is_blocked) {
            $target->tokens()->delete();
        }

        return response()->json($target->loadCount('games')->toAdminArray());
    }

    public function destroy(Request $request, int $id): JsonResponse|Response
    {
        if ($denied = $this->ensureAdmin($request)) {
            return $denied;
        }

        $target = User::with('games')->find($id);
        if (! $target) {
            return response()->json(['message' => 'Benutzer nicht gefunden.'], 404);
        }

        if ($target->id === $request->user()->id) {
            return response()->json([
                'message' => 'Du kannst dein eigenes Konto nicht löschen.',
            ], 422);
        }

        if ($target->isSuperAdmin()) {
            return response()->json([
                'message' => 'Der Haupt-Administrator kann nicht gelöscht werden.',
            ], 422);
        }

        foreach ($target->games as $game) {
            Storage::disk('public')->deleteDirectory("games/{$game->id}");
        }

        $target->tokens()->delete();
        $target->delete();

        return response()->noContent();
    }

    private function ensureAdmin(Request $request): ?JsonResponse
    {
        $user = $request->user();
        if (! $user || ! $user->isAdmin() || $user->is_blocked) {
            return response()->json([
                'message' => 'Nur Administratoren dürfen Benutzer verwalten.',
            ], 403);
        }

        return null;
    }
}
