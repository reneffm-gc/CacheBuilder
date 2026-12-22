<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\BookingCalendar;
use App\Models\CalendarMediaFile;
use App\Models\CalendarStage;
use App\Models\Game;
use App\Support\BookingMailService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class BookingCalendarController extends Controller
{
    private function ensureAdmin(Request $request): ?JsonResponse
    {
        if (! $request->user()?->isAdmin()) {
            return response()->json([
                'message' => 'Die Terminkalender-Funktion ist derzeit nur für Administratoren freigeschaltet.',
            ], 403);
        }

        return null;
    }

    public function index(Request $request): JsonResponse
    {
        if ($denied = $this->ensureAdmin($request)) {
            return $denied;
        }
        $ownerId = $request->user()->id;
        $nowUtc = now();

        $calendars = BookingCalendar::with('mediaFiles', 'stages')
            ->where('owner_id', $ownerId)
            ->orderByDesc('updated_at')
            ->get()
            ->map(function (BookingCalendar $cal) use ($nowUtc) {
                $upcoming = Booking::where('calendar_id', $cal->id)
                    ->where('status', 'confirmed')
                    ->where('slot_end_at', '>', $nowUtc)
                    ->count();

                return $cal->toOwnerArray($upcoming, $cal->stages->count());
            })
            ->values();

        return response()->json($calendars);
    }

    public function show(Request $request, string $id): JsonResponse
    {
        if ($denied = $this->ensureAdmin($request)) {
            return $denied;
        }
        $cal = BookingCalendar::with('mediaFiles', 'stages')->find($id);
        if (! $cal) {
            return response()->json(['message' => 'Terminkalender nicht gefunden.'], 404);
        }
        if ($cal->owner_id !== $request->user()->id) {
            return response()->json(['message' => 'Kein Zugriff auf diesen Terminkalender.'], 403);
        }

        $upcoming = Booking::where('calendar_id', $cal->id)
            ->where('status', 'confirmed')
            ->where('slot_end_at', '>', now())
            ->count();

        return response()->json($cal->toOwnerArray($upcoming, $cal->stages->count()));
    }

    public function store(Request $request): JsonResponse
    {
        if ($denied = $this->ensureAdmin($request)) {
            return $denied;
        }
        $data = $this->validateCalendar($request);
        if (! empty($data['gameId'])) {
            $ownsGame = Game::where('id', $data['gameId'])
                ->where('owner_id', $request->user()->id)
                ->exists();
            if (! $ownsGame) {
                return response()->json(['message' => 'Verknüpftes Spiel nicht gefunden oder kein Zugriff.'], 422);
            }
        }

        $id = 'cal_'.strtolower(Str::random(12));
        $baseSlug = Str::slug($data['slug'] ?? $data['title']) ?: 'termin';
        $slug = $this->makeUniqueSlug($baseSlug);

        $cal = BookingCalendar::create([
            'id' => $id,
            'owner_id' => $request->user()->id,
            'slug' => $slug,
            ...$this->mapValidatedFields($data),
        ]);

        return response()->json($cal->fresh(['mediaFiles', 'stages'])->toOwnerArray(0, 0), 201);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        if ($denied = $this->ensureAdmin($request)) {
            return $denied;
        }
        $cal = BookingCalendar::find($id);
        if (! $cal) {
            return response()->json(['message' => 'Terminkalender nicht gefunden.'], 404);
        }
        if ($cal->owner_id !== $request->user()->id) {
            return response()->json(['message' => 'Kein Zugriff auf diesen Terminkalender.'], 403);
        }

        $data = $this->validateCalendar($request);
        if (! empty($data['gameId'])) {
            $ownsGame = Game::where('id', $data['gameId'])
                ->where('owner_id', $request->user()->id)
                ->exists();
            if (! $ownsGame) {
                return response()->json(['message' => 'Verknüpftes Spiel nicht gefunden oder kein Zugriff.'], 422);
            }
        }

        $baseSlug = Str::slug($data['slug'] ?? $cal->slug) ?: 'termin';
        $slug = $this->makeUniqueSlug($baseSlug, $cal->id);

        $fields = $this->mapValidatedFields($data);
        if (! empty($fields['background_media_id'])) {
            $validMedia = CalendarMediaFile::where('calendar_id', $cal->id)
                ->where('id', $fields['background_media_id'])
                ->exists();
            if (! $validMedia) {
                $fields['background_media_id'] = null;
            }
        }

        $cal->update([
            'slug' => $slug,
            ...$fields,
        ]);

        $upcoming = Booking::where('calendar_id', $cal->id)
            ->where('status', 'confirmed')
            ->where('slot_end_at', '>', now())
            ->count();

        $fresh = $cal->fresh(['mediaFiles', 'stages']);

        return response()->json($fresh->toOwnerArray($upcoming, $fresh->stages->count()));
    }

    public function destroy(Request $request, string $id): JsonResponse|Response
    {
        if ($denied = $this->ensureAdmin($request)) {
            return $denied;
        }
        $cal = BookingCalendar::find($id);
        if (! $cal) {
            return response()->json(['message' => 'Terminkalender nicht gefunden.'], 404);
        }
        if ($cal->owner_id !== $request->user()->id) {
            return response()->json(['message' => 'Kein Zugriff auf diesen Terminkalender.'], 403);
        }

        Storage::disk('public')->deleteDirectory("calendars/{$cal->id}");
        $cal->delete();

        return response()->noContent();
    }

    public function bookings(Request $request, string $id): JsonResponse
    {
        if ($denied = $this->ensureAdmin($request)) {
            return $denied;
        }
        $cal = BookingCalendar::find($id);
        if (! $cal) {
            return response()->json(['message' => 'Terminkalender nicht gefunden.'], 404);
        }
        if ($cal->owner_id !== $request->user()->id) {
            return response()->json(['message' => 'Kein Zugriff auf diesen Terminkalender.'], 403);
        }

        $scope = (string) $request->query('scope', 'upcoming');
        $query = Booking::where('calendar_id', $cal->id);

        if ($scope === 'upcoming') {
            $query->where('slot_end_at', '>', now())
                ->whereIn('status', ['confirmed', 'pending'])
                ->orderBy('slot_start_at');
        } else {
            $query->orderByDesc('slot_start_at');
        }

        $items = $query->limit(250)->get()->map(static fn (Booking $b) => $b->toOwnerArray())->values();

        return response()->json(['bookings' => $items]);
    }

    public function cancelBooking(Request $request, string $id, string $bookingId): JsonResponse
    {
        if ($denied = $this->ensureAdmin($request)) {
            return $denied;
        }
        $cal = BookingCalendar::find($id);
        if (! $cal) {
            return response()->json(['message' => 'Terminkalender nicht gefunden.'], 404);
        }
        if ($cal->owner_id !== $request->user()->id) {
            return response()->json(['message' => 'Kein Zugriff auf diesen Terminkalender.'], 403);
        }

        $booking = Booking::where('calendar_id', $cal->id)->where('id', $bookingId)->first();
        if (! $booking) {
            return response()->json(['message' => 'Buchung nicht gefunden.'], 404);
        }

        $reason = trim((string) $request->input('reason', ''));
        if ($booking->status !== 'cancelled') {
            $booking->status = 'cancelled';
            $booking->cancelled_at = now();
            $booking->confirm_token = null;
            $booking->save();

            if ($booking->player_email !== '') {
                try {
                    BookingMailService::sendCancellationNotice($cal, $booking, $reason, true);
                } catch (\Throwable) {
                    // Statusänderung bleibt gespeichert
                }
            }
        }

        return response()->json($booking->toOwnerArray());
    }

    public function maintenanceNotify(Request $request, string $id): JsonResponse
    {
        if ($denied = $this->ensureAdmin($request)) {
            return $denied;
        }
        $cal = BookingCalendar::find($id);
        if (! $cal) {
            return response()->json(['message' => 'Terminkalender nicht gefunden.'], 404);
        }
        if ($cal->owner_id !== $request->user()->id) {
            return response()->json(['message' => 'Kein Zugriff auf diesen Terminkalender.'], 403);
        }

        $validated = $request->validate([
            'message' => ['required', 'string', 'min:3', 'max:2000'],
            'setMaintenanceStatus' => ['nullable', 'boolean'],
            'cancelUpcoming' => ['nullable', 'boolean'],
        ], [
            'message.required' => 'Bitte gib eine Nachricht für die betroffenen Teams ein.',
        ]);

        $message = trim($validated['message']);
        $setMaintenance = (bool) ($validated['setMaintenanceStatus'] ?? false);
        $cancelUpcoming = (bool) ($validated['cancelUpcoming'] ?? false);

        if ($setMaintenance) {
            $cal->status = 'maintenance';
            $cal->maintenance_note = $message;
            $cal->save();
        }

        $nowUtc = now();
        $targets = Booking::where('calendar_id', $cal->id)
            ->where('status', 'confirmed')
            ->where('slot_end_at', '>', $nowUtc)
            ->get();

        $notified = 0;
        $cancelled = 0;
        foreach ($targets as $booking) {
            if ($cancelUpcoming) {
                $booking->status = 'cancelled';
                $booking->cancelled_at = $nowUtc;
                $booking->confirm_token = null;
                $booking->save();
                $cancelled++;
            }

            if ($booking->player_email !== '') {
                try {
                    BookingMailService::sendMaintenanceNotice($cal, $booking, $message, $cancelUpcoming);
                    $notified++;
                } catch (\Throwable) {
                    // Weiter mit den übrigen Empfängern
                }
            }
        }

        $upcoming = Booking::where('calendar_id', $cal->id)
            ->where('status', 'confirmed')
            ->where('slot_end_at', '>', $nowUtc)
            ->count();

        $fresh = $cal->fresh(['mediaFiles', 'stages']);

        return response()->json([
            'notifiedCount' => $notified,
            'cancelledCount' => $cancelled,
            'calendar' => $fresh->toOwnerArray($upcoming, $fresh->stages->count()),
        ]);
    }

    // --- Media endpoints ---

    public function listMedia(Request $request, string $id): JsonResponse
    {
        if ($denied = $this->ensureAdmin($request)) {
            return $denied;
        }
        $cal = BookingCalendar::find($id);
        if (! $cal) {
            return response()->json(['message' => 'Terminkalender nicht gefunden.'], 404);
        }
        if ($cal->owner_id !== $request->user()->id) {
            return response()->json(['message' => 'Kein Zugriff auf diesen Terminkalender.'], 403);
        }

        $items = CalendarMediaFile::where('calendar_id', $cal->id)
            ->orderByDesc('created_at')
            ->get()
            ->map(static fn (CalendarMediaFile $m) => $m->toFrontendArray())
            ->values();

        return response()->json(['media' => $items]);
    }

    public function uploadMedia(Request $request, string $id): JsonResponse
    {
        if ($denied = $this->ensureAdmin($request)) {
            return $denied;
        }
        $cal = BookingCalendar::find($id);
        if (! $cal) {
            return response()->json(['message' => 'Terminkalender nicht gefunden.'], 404);
        }
        if ($cal->owner_id !== $request->user()->id) {
            return response()->json(['message' => 'Kein Zugriff auf diesen Terminkalender.'], 403);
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

        $path = Storage::disk('public')->putFile("calendars/{$cal->id}", $file);

        $media = CalendarMediaFile::create([
            'id' => 'cmed_'.strtolower(Str::random(10)),
            'calendar_id' => $cal->id,
            'kind' => $kind,
            'label' => Str::limit((string) $label, 200, ''),
            'mime_type' => $mimeType,
            'original_name' => Str::limit($originalName, 255, ''),
            'storage_path' => $path,
            'size_bytes' => $file->getSize() ?: 0,
        ]);

        return response()->json($media->toFrontendArray(), 201);
    }

    public function deleteMedia(Request $request, string $id, string $mediaId): JsonResponse|Response
    {
        if ($denied = $this->ensureAdmin($request)) {
            return $denied;
        }
        $cal = BookingCalendar::find($id);
        if (! $cal) {
            return response()->json(['message' => 'Terminkalender nicht gefunden.'], 404);
        }
        if ($cal->owner_id !== $request->user()->id) {
            return response()->json(['message' => 'Kein Zugriff auf diesen Terminkalender.'], 403);
        }

        $media = CalendarMediaFile::where('calendar_id', $cal->id)->where('id', $mediaId)->first();
        if (! $media) {
            return response()->json(['message' => 'Mediendatei nicht gefunden.'], 404);
        }

        if ($cal->background_media_id === $media->id) {
            $cal->background_media_id = null;
            $cal->save();
        }
        CalendarStage::where('calendar_id', $cal->id)
            ->where('background_media_id', $media->id)
            ->update(['background_media_id' => null]);
        CalendarStage::where('calendar_id', $cal->id)
            ->where('audio_media_id', $media->id)
            ->update(['audio_media_id' => null]);

        Storage::disk('public')->delete($media->storage_path);
        $media->delete();

        return response()->noContent();
    }

    // --- Stage endpoints ---

    public function listStages(Request $request, string $id): JsonResponse
    {
        if ($denied = $this->ensureAdmin($request)) {
            return $denied;
        }
        $cal = BookingCalendar::with('mediaFiles')->find($id);
        if (! $cal) {
            return response()->json(['message' => 'Terminkalender nicht gefunden.'], 404);
        }
        if ($cal->owner_id !== $request->user()->id) {
            return response()->json(['message' => 'Kein Zugriff auf diesen Terminkalender.'], 403);
        }

        $mediaById = $cal->mediaFiles->keyBy('id');
        $stages = CalendarStage::where('calendar_id', $cal->id)
            ->orderBy('sort_order')
            ->orderBy('created_at')
            ->get()
            ->map(static function (CalendarStage $s) use ($mediaById) {
                $bgUrl = $s->background_media_id ? $mediaById->get($s->background_media_id)?->getUrl() : null;
                $audioUrl = $s->audio_media_id ? $mediaById->get($s->audio_media_id)?->getUrl() : null;

                return $s->toOwnerArray($bgUrl, $audioUrl);
            })
            ->values();

        return response()->json(['stages' => $stages]);
    }

    public function storeStage(Request $request, string $id): JsonResponse
    {
        if ($denied = $this->ensureAdmin($request)) {
            return $denied;
        }
        $cal = BookingCalendar::find($id);
        if (! $cal) {
            return response()->json(['message' => 'Terminkalender nicht gefunden.'], 404);
        }
        if ($cal->owner_id !== $request->user()->id) {
            return response()->json(['message' => 'Kein Zugriff auf diesen Terminkalender.'], 403);
        }

        $data = $this->validateStage($request);
        $bgId = $this->validCalendarMediaId($cal->id, $data['backgroundMediaId'] ?? null);
        $audioId = $this->validCalendarMediaId($cal->id, $data['audioMediaId'] ?? null);

        $stage = CalendarStage::create([
            'id' => 'stg_'.strtolower(Str::random(10)),
            'calendar_id' => $cal->id,
            'stage_type' => $data['stageType'],
            'sort_order' => (int) ($data['sortOrder'] ?? 0),
            'title' => trim($data['title']),
            'body' => (string) ($data['body'] ?? ''),
            'spoiler_text' => (string) ($data['spoilerText'] ?? ''),
            'qr_token' => strtolower(Str::random(16)),
            'activation_code' => trim((string) ($data['activationCode'] ?? '')),
            'code_case_sensitive' => (bool) ($data['codeCaseSensitive'] ?? false),
            'require_access_code' => (bool) ($data['requireAccessCode'] ?? false),
            'background_media_id' => $bgId,
            'audio_media_id' => $audioId,
        ]);

        return response()->json($this->formatOwnerStage($stage), 201);
    }

    public function updateStage(Request $request, string $id, string $stageId): JsonResponse
    {
        if ($denied = $this->ensureAdmin($request)) {
            return $denied;
        }
        $cal = BookingCalendar::find($id);
        if (! $cal) {
            return response()->json(['message' => 'Terminkalender nicht gefunden.'], 404);
        }
        if ($cal->owner_id !== $request->user()->id) {
            return response()->json(['message' => 'Kein Zugriff auf diesen Terminkalender.'], 403);
        }

        $stage = CalendarStage::where('calendar_id', $cal->id)->where('id', $stageId)->first();
        if (! $stage) {
            return response()->json(['message' => 'Stage nicht gefunden.'], 404);
        }

        $data = $this->validateStage($request);
        $stage->update([
            'stage_type' => $data['stageType'],
            'sort_order' => (int) ($data['sortOrder'] ?? $stage->sort_order),
            'title' => trim($data['title']),
            'body' => (string) ($data['body'] ?? ''),
            'spoiler_text' => (string) ($data['spoilerText'] ?? ''),
            'activation_code' => trim((string) ($data['activationCode'] ?? '')),
            'code_case_sensitive' => (bool) ($data['codeCaseSensitive'] ?? false),
            'require_access_code' => (bool) ($data['requireAccessCode'] ?? false),
            'background_media_id' => $this->validCalendarMediaId($cal->id, $data['backgroundMediaId'] ?? null),
            'audio_media_id' => $this->validCalendarMediaId($cal->id, $data['audioMediaId'] ?? null),
        ]);

        return response()->json($this->formatOwnerStage($stage->fresh()));
    }

    public function deleteStage(Request $request, string $id, string $stageId): JsonResponse|Response
    {
        if ($denied = $this->ensureAdmin($request)) {
            return $denied;
        }
        $cal = BookingCalendar::find($id);
        if (! $cal) {
            return response()->json(['message' => 'Terminkalender nicht gefunden.'], 404);
        }
        if ($cal->owner_id !== $request->user()->id) {
            return response()->json(['message' => 'Kein Zugriff auf diesen Terminkalender.'], 403);
        }

        $stage = CalendarStage::where('calendar_id', $cal->id)->where('id', $stageId)->first();
        if (! $stage) {
            return response()->json(['message' => 'Stage nicht gefunden.'], 404);
        }

        $stage->delete();

        return response()->noContent();
    }

    private function validCalendarMediaId(string $calendarId, ?string $mediaId): ?string
    {
        if (! $mediaId) {
            return null;
        }
        $exists = CalendarMediaFile::where('calendar_id', $calendarId)
            ->where('id', $mediaId)
            ->exists();

        return $exists ? $mediaId : null;
    }

    private function formatOwnerStage(CalendarStage $stage): array
    {
        $bgUrl = $stage->background_media_id
            ? CalendarMediaFile::find($stage->background_media_id)?->getUrl()
            : null;
        $audioUrl = $stage->audio_media_id
            ? CalendarMediaFile::find($stage->audio_media_id)?->getUrl()
            : null;

        return $stage->toOwnerArray($bgUrl, $audioUrl);
    }

    private function validateStage(Request $request): array
    {
        return $request->validate([
            'stageType' => ['required', 'string', Rule::in(['start', 'waypoint', 'hint', 'final'])],
            'sortOrder' => ['nullable', 'integer', 'min:0', 'max:9999'],
            'title' => ['required', 'string', 'max:200'],
            'body' => ['nullable', 'string', 'max:10000'],
            'spoilerText' => ['nullable', 'string', 'max:5000'],
            'activationCode' => ['nullable', 'string', 'max:64'],
            'codeCaseSensitive' => ['nullable', 'boolean'],
            'requireAccessCode' => ['nullable', 'boolean'],
            'backgroundMediaId' => ['nullable', 'string', 'max:64'],
            'audioMediaId' => ['nullable', 'string', 'max:64'],
        ], [
            'title.required' => 'Bitte gib einen Titel für die Stage an.',
        ]);
    }

    private function validateCalendar(Request $request): array
    {
        return $request->validate([
            'title' => ['required', 'string', 'max:200'],
            'slug' => ['nullable', 'string', 'max:140'],
            'gcCode' => ['nullable', 'string', 'max:32'],
            'gameId' => ['nullable', 'string', 'max:64'],
            'description' => ['nullable', 'string', 'max:4000'],
            'meetingPoint' => ['nullable', 'string', 'max:300'],
            'timezone' => ['nullable', 'string', 'max:64'],
            'status' => ['nullable', 'string', Rule::in(['active', 'maintenance', 'paused'])],
            'bookingEnabled' => ['nullable', 'boolean'],
            'maintenanceNote' => ['nullable', 'string', 'max:2000'],
            'customTexts' => ['nullable', 'array'],
            'customTexts.intro' => ['nullable', 'string', 'max:4000'],
            'customTexts.rules' => ['nullable', 'string', 'max:4000'],
            'customTexts.confirmation' => ['nullable', 'string', 'max:4000'],
            'customTexts.footer' => ['nullable', 'string', 'max:1000'],
            'emailTemplates' => ['nullable', 'array'],
            'backgroundMediaId' => ['nullable', 'string', 'max:64'],
            'openAccess' => ['nullable', 'array'],
            'openAccess.enabled' => ['nullable', 'boolean'],
            'openAccess.generalCode' => ['nullable', 'string', 'max:64'],
            'openAccess.startDate' => ['nullable', 'string', 'max:10'],
            'openAccess.endDate' => ['nullable', 'string', 'max:10'],
            'openAccess.weekdays' => ['nullable', 'array'],
            'openAccess.weekdays.*' => ['integer', 'min:0', 'max:6'],
            'openAccess.startTime' => ['nullable', 'string', 'max:5'],
            'openAccess.endTime' => ['nullable', 'string', 'max:5'],
            'openAccess.note' => ['nullable', 'string', 'max:1000'],
            'slotDurationMinutes' => ['required', 'integer', 'min:15', 'max:720'],
            'bufferMinutes' => ['nullable', 'integer', 'min:0', 'max:240'],
            'maxTeamsPerSlot' => ['required', 'integer', 'min:1', 'max:20'],
            'maxPersonsPerTeam' => ['required', 'integer', 'min:1', 'max:30'],
            'minLeadHours' => ['nullable', 'integer', 'min:0', 'max:168'],
            'maxAdvanceDays' => ['nullable', 'integer', 'min:1', 'max:180'],
            'schedule' => ['required', 'array'],
            'schedule.weekdays' => ['required', 'array', 'min:1'],
            'schedule.weekdays.*' => ['integer', 'min:0', 'max:6'],
            'schedule.slotTimes' => ['required', 'array', 'min:1'],
            'schedule.slotTimes.*' => ['string', 'regex:/^\d{2}:\d{2}$/'],
            'schedule.blockedDates' => ['nullable', 'array'],
            'schedule.blockedDates.*' => ['string', 'regex:/^\d{4}-\d{2}-\d{2}$/'],
            'startCodeMode' => ['required', 'string', Rule::in(['none', 'fixed', 'per_booking'])],
            'fixedStartCode' => ['nullable', 'string', 'max:64'],
            'startCodePrefix' => ['nullable', 'string', 'max:16'],
            'startCodeDelivery' => ['required', 'string', Rule::in(['immediate', 'before_slot'])],
            'startCodeHoursBefore' => ['nullable', 'integer', 'min:1', 'max:72'],
            'requireEmailConfirm' => ['nullable', 'boolean'],
            'pendingExpireMinutes' => ['nullable', 'integer', 'min:5', 'max:1440'],
            'reminderHoursBefore' => ['nullable', 'integer', 'min:0', 'max:168'],
            'retentionDays' => ['nullable', 'integer', 'min:1', 'max:365'],
        ], [
            'title.required' => 'Bitte gib einen Titel für den Terminkalender an.',
            'schedule.weekdays.min' => 'Bitte wähle mindestens einen Wochentag aus.',
            'schedule.slotTimes.min' => 'Bitte lege mindestens eine Uhrzeit fest.',
        ]);
    }

    private function mapValidatedFields(array $data): array
    {
        $tz = (string) ($data['timezone'] ?? 'Europe/Berlin');
        if (! in_array($tz, timezone_identifiers_list(), true)) {
            $tz = 'Europe/Berlin';
        }

        $customTexts = is_array($data['customTexts'] ?? null) ? $data['customTexts'] : [];
        $rawTemplates = is_array($data['emailTemplates'] ?? null) ? $data['emailTemplates'] : [];
        $cleanTemplates = [];
        foreach (['confirm', 'confirmed', 'reminder', 'startCode', 'cancel'] as $key) {
            $entry = is_array($rawTemplates[$key] ?? null) ? $rawTemplates[$key] : [];
            $cleanTemplates[$key] = [
                'subject' => Str::limit(trim((string) ($entry['subject'] ?? '')), 200, ''),
                'body' => Str::limit(trim((string) ($entry['body'] ?? '')), 4000, ''),
            ];
        }

        $rawOpen = is_array($data['openAccess'] ?? null) ? $data['openAccess'] : [];
        $openWeekdays = array_values(array_unique(array_map(
            'intval',
            array_filter($rawOpen['weekdays'] ?? [0, 1, 2, 3, 4, 5, 6], static fn ($d) => is_numeric($d) && (int) $d >= 0 && (int) $d <= 6)
        )));
        sort($openWeekdays);

        return [
            'game_id' => ! empty($data['gameId']) ? $data['gameId'] : null,
            'title' => trim($data['title']),
            'gc_code' => strtoupper(trim((string) ($data['gcCode'] ?? ''))),
            'description' => trim((string) ($data['description'] ?? '')),
            'meeting_point' => trim((string) ($data['meetingPoint'] ?? '')),
            'timezone' => $tz,
            'status' => $data['status'] ?? 'active',
            'booking_enabled' => (bool) ($data['bookingEnabled'] ?? true),
            'maintenance_note' => trim((string) ($data['maintenanceNote'] ?? '')),
            'custom_texts_json' => [
                'intro' => trim((string) ($customTexts['intro'] ?? '')),
                'rules' => trim((string) ($customTexts['rules'] ?? '')),
                'confirmation' => trim((string) ($customTexts['confirmation'] ?? '')),
                'footer' => trim((string) ($customTexts['footer'] ?? '')),
            ],
            'email_templates_json' => $cleanTemplates,
            'background_media_id' => ! empty($data['backgroundMediaId']) ? $data['backgroundMediaId'] : null,
            'open_access_json' => [
                'enabled' => (bool) ($rawOpen['enabled'] ?? false),
                'generalCode' => trim((string) ($rawOpen['generalCode'] ?? '')),
                'startDate' => trim((string) ($rawOpen['startDate'] ?? '')),
                'endDate' => trim((string) ($rawOpen['endDate'] ?? '')),
                'weekdays' => $openWeekdays,
                'startTime' => trim((string) ($rawOpen['startTime'] ?? '00:00')),
                'endTime' => trim((string) ($rawOpen['endTime'] ?? '23:59')),
                'note' => trim((string) ($rawOpen['note'] ?? '')),
            ],
            'slot_duration_minutes' => (int) $data['slotDurationMinutes'],
            'buffer_minutes' => (int) ($data['bufferMinutes'] ?? 0),
            'max_teams_per_slot' => (int) $data['maxTeamsPerSlot'],
            'max_persons_per_team' => (int) $data['maxPersonsPerTeam'],
            'min_lead_hours' => (int) ($data['minLeadHours'] ?? 2),
            'max_advance_days' => (int) ($data['maxAdvanceDays'] ?? 30),
            'schedule_json' => [
                'weekdays' => array_values(array_unique(array_map('intval', $data['schedule']['weekdays']))),
                'slotTimes' => array_values(array_unique($data['schedule']['slotTimes'])),
                'blockedDates' => array_values(array_unique($data['schedule']['blockedDates'] ?? [])),
            ],
            'start_code_mode' => $data['startCodeMode'],
            'fixed_start_code' => trim((string) ($data['fixedStartCode'] ?? '')),
            'start_code_prefix' => strtoupper(trim((string) ($data['startCodePrefix'] ?? 'CB'))) ?: 'CB',
            'start_code_delivery' => $data['startCodeDelivery'],
            'start_code_hours_before' => (int) ($data['startCodeHoursBefore'] ?? 2),
            'require_email_confirm' => (bool) ($data['requireEmailConfirm'] ?? true),
            'pending_expire_minutes' => (int) ($data['pendingExpireMinutes'] ?? 30),
            'reminder_hours_before' => (int) ($data['reminderHoursBefore'] ?? 24),
            'retention_days' => (int) ($data['retentionDays'] ?? 30),
        ];
    }

    private function makeUniqueSlug(string $baseSlug, ?string $ignoreId = null): string
    {
        $slug = Str::limit($baseSlug, 128, '');
        $exists = BookingCalendar::where('slug', $slug)
            ->when($ignoreId, static fn ($q) => $q->where('id', '!=', $ignoreId))
            ->exists();
        if (! $exists) {
            return $slug;
        }

        for ($i = 0; $i < 10; $i++) {
            $candidate = Str::limit($slug, 120, '').'-'.strtolower(Str::random(5));
            $taken = BookingCalendar::where('slug', $candidate)
                ->when($ignoreId, static fn ($q) => $q->where('id', '!=', $ignoreId))
                ->exists();
            if (! $taken) {
                return $candidate;
            }
        }

        return Str::limit($slug, 115, '').'-'.time();
    }
}
