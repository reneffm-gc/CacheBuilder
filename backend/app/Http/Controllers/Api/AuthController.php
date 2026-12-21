<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Hash;

class AuthController extends Controller
{
    public function register(Request $request): JsonResponse
    {
        $data = $request->validate(
            [
                'name' => ['required', 'string', 'max:120'],
                'email' => ['required', 'email', 'max:190', 'unique:users,email'],
                'password' => ['required', 'string', 'min:8', 'confirmed'],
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

        $user = User::create([
            'name' => $data['name'],
            'email' => strtolower($data['email']),
            'password' => $data['password'],
        ]);

        $token = $user->createToken('web')->plainTextToken;

        return response()->json([
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
            ],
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

        if (! $user || ! Hash::check($data['password'], $user->password)) {
            return response()->json([
                'message' => 'E-Mail oder Passwort ist falsch.',
            ], 422);
        }

        $token = $user->createToken('web')->plainTextToken;

        return response()->json([
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
            ],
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

        return response()->json([
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
            ],
        ]);
    }
}
