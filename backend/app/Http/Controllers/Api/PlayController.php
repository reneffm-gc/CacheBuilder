<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Game;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class PlayController extends Controller
{
    /**
     * Öffentlicher Endpunkt ohne Login: liefert veröffentlichte Spiele oder Entwürfe mit gültigem Beta-Token.
     */
    public function show(Request $request, string $slugOrId): JsonResponse
    {
        $game = Game::where(function ($query) use ($slugOrId) {
            $query->where('slug', $slugOrId)
                ->orWhere('id', $slugOrId);
        })->first();

        if (! $game) {
            return response()->json([
                'message' => 'Spiel nicht gefunden oder noch nicht veröffentlicht.',
            ], 404);
        }

        $beta = trim((string) $request->query('beta', ''));
        $isValidBeta = $beta !== ''
            && is_string($game->beta_token)
            && $game->beta_token !== ''
            && hash_equals($game->beta_token, $beta);

        if ($game->status !== 'published' && ! $isValidBeta) {
            return response()->json([
                'message' => 'Spiel nicht gefunden oder noch nicht veröffentlicht.',
            ], 404);
        }

        $payload = $game->toFrontendArray(false);
        if ($game->status !== 'published' && $isValidBeta) {
            $payload['betaPreview'] = true;
        }

        return response()->json($payload);
    }

    /**
     * Anonyme Spiel-Ereignisse (Start / Abschluss) ohne Login erfassen.
     */
    public function recordEvent(Request $request, string $slugOrId): JsonResponse
    {
        $validated = $request->validate([
            'type' => ['required', 'string', Rule::in(['start', 'complete'])],
            'completionCode' => ['nullable', 'string', 'max:32'],
            'durationSeconds' => ['nullable', 'integer', 'min:0', 'max:864000'],
        ]);

        $game = Game::where('status', 'published')
            ->where(function ($query) use ($slugOrId) {
                $query->where('slug', $slugOrId)
                    ->orWhere('id', $slugOrId);
            })
            ->first();

        if (! $game) {
            return response()->json([
                'message' => 'Spiel nicht gefunden oder noch nicht veröffentlicht.',
            ], 404);
        }

        if ($validated['type'] === 'start') {
            $game->increment('starts_count');
        } else {
            $game->increment('completions_count');
            $codeEnabled = data_get($game->definition_json, 'meta.completionCodeEnabled', true) !== false;
            $rawCode = isset($validated['completionCode'])
                ? strtoupper(trim($validated['completionCode']))
                : '';
            DB::table('game_completions')->insert([
                'game_id' => $game->id,
                'completion_code' => ($codeEnabled && $rawCode !== '') ? $rawCode : null,
                'duration_seconds' => $validated['durationSeconds'] ?? null,
                'completed_at' => now(),
            ]);
        }

        $game->refresh();

        return response()->json([
            'ok' => true,
            'stats' => [
                'startsCount' => (int) $game->starts_count,
                'completionsCount' => (int) $game->completions_count,
            ],
        ]);
    }
}
