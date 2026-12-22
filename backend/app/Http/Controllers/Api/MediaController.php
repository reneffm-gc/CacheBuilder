<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Game;
use App\Models\MediaFile;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class MediaController extends Controller
{
    public function store(Request $request, string $gameId): JsonResponse
    {
        $game = Game::find($gameId);

        if (! $game) {
            return response()->json(['message' => 'Spiel nicht gefunden.'], 404);
        }

        if ($game->owner_id !== $request->user()->id) {
            return response()->json(['message' => 'Kein Zugriff auf dieses Spiel.'], 403);
        }

        $request->validate([
            'file' => [
                'required',
                'file',
                'max:10240',
                'mimes:jpg,jpeg,png,webp,gif,mp3,wav,ogg,m4a',
            ],
            'label' => ['nullable', 'string', 'max:200'],
        ]);

        $file = $request->file('file');
        $mimeType = (string) ($file->getMimeType() ?? 'application/octet-stream');
        $extension = strtolower((string) $file->getClientOriginalExtension());
        if (str_contains(strtolower($mimeType), 'svg') || $extension === 'svg') {
            return response()->json([
                'message' => 'SVG-Dateien sind aus Sicherheitsgründen nicht erlaubt. Bitte nutze JPG, PNG, WebP oder GIF.',
            ], 422);
        }
        $kind = str_starts_with($mimeType, 'audio/') ? 'audio' : 'image';
        $originalName = $file->getClientOriginalName();
        $label = $request->input('label') ?: pathinfo($originalName, PATHINFO_FILENAME);

        $path = Storage::disk('public')->putFile("games/{$game->id}", $file);

        $media = MediaFile::create([
            'id' => 'media_'.strtolower(Str::random(10)),
            'game_id' => $game->id,
            'kind' => $kind,
            'label' => Str::limit((string) $label, 200, ''),
            'mime_type' => $mimeType,
            'original_name' => Str::limit($originalName, 255, ''),
            'storage_path' => $path,
            'size_bytes' => $file->getSize() ?: 0,
        ]);

        return response()->json($media->toFrontendArray(), 201);
    }

    public function destroy(Request $request, string $gameId, string $mediaId): JsonResponse|Response
    {
        $game = Game::find($gameId);

        if (! $game) {
            return response()->json(['message' => 'Spiel nicht gefunden.'], 404);
        }

        if ($game->owner_id !== $request->user()->id) {
            return response()->json(['message' => 'Kein Zugriff auf dieses Spiel.'], 403);
        }

        $media = MediaFile::where('game_id', $game->id)->where('id', $mediaId)->first();

        if (! $media) {
            return response()->json(['message' => 'Mediendatei nicht gefunden.'], 404);
        }

        Storage::disk('public')->delete($media->storage_path);
        $media->delete();

        return response()->noContent();
    }
}
