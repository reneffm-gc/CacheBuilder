<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Game;
use Illuminate\Http\JsonResponse;

class PlayController extends Controller
{
    /**
     * Öffentlicher Endpunkt ohne Login: liefert ausschließlich veröffentlichte Spiele.
     */
    public function show(string $slugOrId): JsonResponse
    {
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

        return response()->json($game->toFrontendArray());
    }
}
