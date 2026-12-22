<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Game;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class GameController extends Controller
{
    private const MAX_GAME_PAYLOAD_BYTES = 2_097_152; // 2 MB

    private function isPayloadTooLarge(Request $request): bool
    {
        return strlen((string) $request->getContent()) > self::MAX_GAME_PAYLOAD_BYTES;
    }

    public function index(Request $request): JsonResponse
    {
        $games = Game::where('owner_id', $request->user()->id)
            ->orderByDesc('updated_at')
            ->get()
            ->map(fn (Game $game) => $game->toFrontendArray(true))
            ->values();

        return response()->json($games);
    }

    public function show(Request $request, string $id): JsonResponse
    {
        $game = Game::find($id);

        if (! $game) {
            return response()->json(['message' => 'Spiel nicht gefunden.'], 404);
        }

        if ($game->owner_id !== $request->user()->id) {
            return response()->json(['message' => 'Kein Zugriff auf dieses Spiel.'], 403);
        }

        return response()->json($game->toFrontendArray(true));
    }

    public function completions(Request $request, string $id): JsonResponse
    {
        $game = Game::find($id);

        if (! $game) {
            return response()->json(['message' => 'Spiel nicht gefunden.'], 404);
        }

        if ($game->owner_id !== $request->user()->id) {
            return response()->json(['message' => 'Kein Zugriff auf dieses Spiel.'], 403);
        }

        $formatRow = static fn (object $row): array => [
            'id' => (int) $row->id,
            'completionCode' => $row->completion_code,
            'durationSeconds' => $row->duration_seconds !== null ? (int) $row->duration_seconds : null,
            'completedAt' => Carbon::parse($row->completed_at)->toIso8601String(),
        ];

        $items = DB::table('game_completions')
            ->where('game_id', $game->id)
            ->orderByDesc('completed_at')
            ->orderByDesc('id')
            ->limit(100)
            ->get()
            ->map($formatRow)
            ->values();

        $code = strtoupper(trim((string) $request->query('code', '')));
        $verification = null;
        if ($code !== '') {
            $match = DB::table('game_completions')
                ->where('game_id', $game->id)
                ->whereRaw('UPPER(completion_code) = ?', [$code])
                ->orderByDesc('completed_at')
                ->orderByDesc('id')
                ->first();

            $verification = [
                'code' => $code,
                'valid' => $match !== null,
                'match' => $match ? $formatRow($match) : null,
            ];
        }

        return response()->json([
            'stats' => [
                'startsCount' => (int) $game->starts_count,
                'completionsCount' => (int) $game->completions_count,
            ],
            'completions' => $items,
            'verification' => $verification,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        if ($this->isPayloadTooLarge($request)) {
            return response()->json([
                'message' => 'Das Spiel-JSON ist zu groß (max. 2 MB). Bitte lade Bilder und Audio-Dateien über den Medien-Tab hoch.',
            ], 413);
        }

        $validated = $this->validateGamePayload($request);
        $payload = $request->all();

        $id = $validated['id'] ?? 'game_'.strtolower(Str::random(12));
        if (Game::where('id', $id)->exists()) {
            $id = 'game_'.strtolower(Str::random(12));
        }

        $baseSlug = Str::slug($validated['slug'] ?? $validated['meta']['title']) ?: 'spiel';
        $slug = $this->makeUniqueSlug($baseSlug);
        $status = $validated['status'] ?? 'draft';

        $game = Game::create([
            'id' => $id,
            'owner_id' => $request->user()->id,
            'slug' => $slug,
            'title' => $validated['meta']['title'],
            'description' => $validated['meta']['description'] ?? '',
            'status' => $status,
            'schema_version' => $validated['schemaVersion'] ?? 1,
            'definition_json' => $payload,
        ]);

        return response()->json($game->toFrontendArray(true), 201);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $game = Game::find($id);

        if (! $game) {
            return response()->json(['message' => 'Spiel nicht gefunden.'], 404);
        }

        if ($game->owner_id !== $request->user()->id) {
            return response()->json(['message' => 'Kein Zugriff auf dieses Spiel.'], 403);
        }

        if ($this->isPayloadTooLarge($request)) {
            return response()->json([
                'message' => 'Das Spiel-JSON ist zu groß (max. 2 MB). Bitte lade Bilder und Audio-Dateien über den Medien-Tab hoch.',
            ], 413);
        }

        $validated = $this->validateGamePayload($request);
        $payload = $request->all();

        $baseSlug = Str::slug($validated['slug'] ?? $game->slug) ?: 'spiel';
        $slug = $this->makeUniqueSlug($baseSlug, $game->id);
        $status = $validated['status'] ?? $game->status;

        $game->update([
            'slug' => $slug,
            'title' => $validated['meta']['title'],
            'description' => $validated['meta']['description'] ?? '',
            'status' => $status,
            'schema_version' => $validated['schemaVersion'] ?? $game->schema_version,
            'definition_json' => $payload,
        ]);

        return response()->json($game->fresh()->toFrontendArray(true));
    }

    public function destroy(Request $request, string $id): JsonResponse|Response
    {
        $game = Game::find($id);

        if (! $game) {
            return response()->json(['message' => 'Spiel nicht gefunden.'], 404);
        }

        if ($game->owner_id !== $request->user()->id) {
            return response()->json(['message' => 'Kein Zugriff auf dieses Spiel.'], 403);
        }

        Storage::disk('public')->deleteDirectory("games/{$game->id}");
        $game->delete();

        return response()->noContent();
    }

    public function rotateBetaToken(Request $request, string $id): JsonResponse
    {
        $game = Game::find($id);

        if (! $game) {
            return response()->json(['message' => 'Spiel nicht gefunden.'], 404);
        }

        if ($game->owner_id !== $request->user()->id) {
            return response()->json(['message' => 'Kein Zugriff auf dieses Spiel.'], 403);
        }

        $token = Str::random(32);
        $game->beta_token = $token;
        $game->save();

        return response()->json(['betaToken' => $token]);
    }

    public function revokeBetaToken(Request $request, string $id): JsonResponse|Response
    {
        $game = Game::find($id);

        if (! $game) {
            return response()->json(['message' => 'Spiel nicht gefunden.'], 404);
        }

        if ($game->owner_id !== $request->user()->id) {
            return response()->json(['message' => 'Kein Zugriff auf dieses Spiel.'], 403);
        }

        $game->beta_token = null;
        $game->save();

        return response()->noContent();
    }

    private function validateGamePayload(Request $request): array
    {
        return $request->validate(
            [
                'id' => ['nullable', 'string', 'max:64'],
                'slug' => ['nullable', 'string', 'max:140'],
                'status' => ['nullable', 'string', Rule::in(['draft', 'published'])],
                'schemaVersion' => ['nullable', 'integer', 'min:1'],
                'meta' => ['required', 'array'],
                'meta.title' => ['required', 'string', 'max:200'],
                'meta.description' => ['nullable', 'string'],
                'zones' => ['present', 'array'],
            ],
            [
                'meta.required' => 'Spiel-Metadaten (meta) fehlen.',
                'meta.array' => 'Spiel-Metadaten (meta) müssen ein Objekt sein.',
                'meta.title.required' => 'Bitte gib einen Spieltitel an.',
                'meta.title.max' => 'Der Spieltitel darf höchstens 200 Zeichen lang sein.',
                'zones.present' => 'Das Feld „zones“ muss vorhanden sein.',
                'zones.array' => 'Das Feld „zones“ muss eine Liste sein.',
                'status.in' => 'Der Status muss „draft“ oder „published“ sein.',
            ]
        );
    }

    private function makeUniqueSlug(string $baseSlug, ?string $ignoreGameId = null): string
    {
        $slug = Str::limit($baseSlug, 128, '');
        $query = Game::where('slug', $slug);
        if ($ignoreGameId) {
            $query->where('id', '!=', $ignoreGameId);
        }

        if (! $query->exists()) {
            return $slug;
        }

        for ($i = 0; $i < 10; $i++) {
            $candidate = Str::limit($slug, 120, '').'-'.strtolower(Str::random(5));
            $exists = Game::where('slug', $candidate)
                ->when($ignoreGameId, fn ($q) => $q->where('id', '!=', $ignoreGameId))
                ->exists();
            if (! $exists) {
                return $candidate;
            }
        }

        return Str::limit($slug, 115, '').'-'.time();
    }
}
