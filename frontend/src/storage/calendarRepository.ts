import {
  ApiError,
  getApiBaseUrl,
  getAuthToken,
  isApiMode,
  parseApiError,
} from '../auth/authClient';
import {
  computeLocalCalendarSlots,
  formatDateISO,
  generateBookingStartCode,
  isOpenAccessWindowActive,
  normalizeCalendar,
  parseLocalSlotDate,
  verifyLocalStageAccess,
  type BookingCalendar,
  type BookingRecord,
  type CalendarMediaAsset,
  type CalendarStage,
  type CreateBookingPayload,
  type CreateBookingResult,
  type MaintenanceNotifyPayload,
  type MaintenanceNotifyResult,
  type PlayerBookingView,
  type PublicCalendarInfo,
  type PublicCalendarView,
  type PublicStageView,
} from '../engine/calendarUtils';
import { slugifyTitle } from '../engine/schema';

export interface CalendarRepository {
  listCalendars(): Promise<BookingCalendar[]>;
  saveCalendar(calendar: BookingCalendar): Promise<BookingCalendar>;
  deleteCalendar(id: string): Promise<void>;
  listBookings(calendarId: string, scope: 'upcoming' | 'all'): Promise<BookingRecord[]>;
  ownerCancelBooking(calendarId: string, bookingId: string, reason?: string): Promise<BookingRecord>;
  maintenanceNotify(
    calendarId: string,
    payload: MaintenanceNotifyPayload
  ): Promise<MaintenanceNotifyResult>;

  // Media (owner)
  listMedia(calendarId: string): Promise<CalendarMediaAsset[]>;
  uploadMedia(calendarId: string, file: File, label?: string): Promise<CalendarMediaAsset>;
  deleteMedia(calendarId: string, mediaId: string): Promise<void>;

  // Stages (owner)
  listStages(calendarId: string): Promise<CalendarStage[]>;
  saveStage(calendarId: string, stage: CalendarStage): Promise<CalendarStage>;
  deleteStage(calendarId: string, stageId: string): Promise<void>;

  // Public player endpoints
  getPublicCalendar(slug: string, fromDate?: string, toDate?: string): Promise<PublicCalendarView | null>;
  createBooking(slug: string, payload: CreateBookingPayload): Promise<CreateBookingResult>;
  confirmBooking(slug: string, token: string): Promise<PlayerBookingView>;
  getManagedBooking(slug: string, manageToken: string): Promise<PlayerBookingView | null>;
  cancelManagedBooking(slug: string, manageToken: string): Promise<PlayerBookingView>;
  getPublicStage(slug: string, token: string, accessCode?: string): Promise<PublicStageView | null>;
  lookupStageByCode(slug: string, stageCode: string, accessCode?: string): Promise<PublicStageView>;
  getIcsUrl(slug: string, manageToken: string): string;
  getBadgeUrl(slug: string, lang: 'de' | 'en'): string;
}

const CALENDARS_KEY = 'cachebuilder:calendars:v1';
const BOOKINGS_KEY = 'cachebuilder:bookings:v1';
const MEDIA_KEY = 'cachebuilder:calendar-media:v1';
const STAGES_KEY = 'cachebuilder:calendar-stages:v1';

function randomToken(len = 24): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  for (let i = 0; i < len; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Datei konnte nicht gelesen werden.'));
    reader.readAsDataURL(file);
  });
}

function toPublicCalendarInfo(
  cal: BookingCalendar,
  media: CalendarMediaAsset[],
  stages: CalendarStage[]
): PublicCalendarInfo {
  const bgMedia = cal.backgroundMediaId
    ? media.find((m) => m.id === cal.backgroundMediaId)
    : undefined;
  const calStages = stages.filter((s) => s.calendarId === cal.id);
  return {
    id: cal.id,
    slug: cal.slug,
    title: cal.title,
    gcCode: cal.gcCode,
    description: cal.description,
    meetingPoint: cal.meetingPoint,
    timezone: cal.timezone,
    status: cal.status,
    bookingEnabled: cal.bookingEnabled,
    maintenanceNote: cal.maintenanceNote,
    customTexts: cal.customTexts,
    backgroundMediaUrl: bgMedia?.url ?? cal.backgroundMediaUrl ?? null,
    hasStages: calStages.length > 0,
    hasCodewordStages: calStages.some((s) => s.activationCode.trim().length > 0),
    openAccess: {
      enabled: cal.openAccess.enabled,
      activeNow: isOpenAccessWindowActive(cal.openAccess),
      requiresCode: cal.openAccess.generalCode.trim().length > 0,
      startDate: cal.openAccess.startDate,
      endDate: cal.openAccess.endDate,
      weekdays: cal.openAccess.weekdays,
      startTime: cal.openAccess.startTime,
      endTime: cal.openAccess.endTime,
      note: cal.openAccess.note,
    },
    slotDurationMinutes: cal.slotDurationMinutes,
    maxTeamsPerSlot: cal.maxTeamsPerSlot,
    maxPersonsPerTeam: cal.maxPersonsPerTeam,
    minLeadHours: cal.minLeadHours,
    maxAdvanceDays: cal.maxAdvanceDays,
    hasStartCode: cal.startCodeMode !== 'none',
    startCodeDelivery: cal.startCodeDelivery,
    startCodeHoursBefore: cal.startCodeHoursBefore,
    requireEmailConfirm: cal.requireEmailConfirm,
    pendingExpireMinutes: cal.pendingExpireMinutes,
    reminderHoursBefore: cal.reminderHoursBefore,
    retentionDays: cal.retentionDays,
  };
}

function toPlayerView(cal: BookingCalendar, b: BookingRecord): PlayerBookingView {
  const visibleCode =
    b.status === 'confirmed' &&
    Boolean(b.startCode) &&
    (cal.startCodeDelivery === 'immediate' || Boolean(b.startCodeSentAt));
  return {
    id: b.id,
    calendarSlug: cal.slug,
    calendarTitle: cal.title,
    gcCode: cal.gcCode,
    meetingPoint: cal.meetingPoint,
    slotDate: b.slotDate,
    slotTime: b.slotTime,
    slotStartAt: b.slotStartAt,
    slotEndAt: b.slotEndAt,
    status: b.status,
    playerName: b.playerName,
    teamSize: b.teamSize,
    startCode: visibleCode ? b.startCode : null,
    startCodePending: b.status === 'confirmed' && Boolean(b.startCode) && !visibleCode,
    startCodeHoursBefore: cal.startCodeHoursBefore,
    manageToken: b.manageToken || '',
    confirmToken: b.confirmToken ?? null,
    confirmedAt: b.confirmedAt ?? null,
    cancelledAt: b.cancelledAt ?? null,
    expiresAt: b.expiresAt ?? null,
  };
}

class LocalCalendarRepository implements CalendarRepository {
  private readCalendars(): BookingCalendar[] {
    try {
      const raw = localStorage.getItem(CALENDARS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as BookingCalendar[]).map(normalizeCalendar) : [];
    } catch {
      return [];
    }
  }

  private writeCalendars(list: BookingCalendar[]): void {
    localStorage.setItem(CALENDARS_KEY, JSON.stringify(list));
  }

  private readBookings(): BookingRecord[] {
    try {
      const raw = localStorage.getItem(BOOKINGS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as BookingRecord[]) : [];
    } catch {
      return [];
    }
  }

  private writeBookings(list: BookingRecord[]): void {
    localStorage.setItem(BOOKINGS_KEY, JSON.stringify(list));
  }

  private readMedia(): CalendarMediaAsset[] {
    try {
      const raw = localStorage.getItem(MEDIA_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as CalendarMediaAsset[]) : [];
    } catch {
      return [];
    }
  }

  private writeMedia(list: CalendarMediaAsset[]): void {
    localStorage.setItem(MEDIA_KEY, JSON.stringify(list));
  }

  private readStages(): CalendarStage[] {
    try {
      const raw = localStorage.getItem(STAGES_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as CalendarStage[]) : [];
    } catch {
      return [];
    }
  }

  private writeStages(list: CalendarStage[]): void {
    localStorage.setItem(STAGES_KEY, JSON.stringify(list));
  }

  private countUpcoming(calId: string, bookings: BookingRecord[]): number {
    const nowMs = Date.now();
    return bookings.filter(
      (b) =>
        b.calendarId === calId &&
        b.status === 'confirmed' &&
        new Date(b.slotEndAt).getTime() > nowMs
    ).length;
  }

  private decorateOwnerCalendar(
    cal: BookingCalendar,
    bookings: BookingRecord[],
    media: CalendarMediaAsset[],
    stages: CalendarStage[]
  ): BookingCalendar {
    const bg = cal.backgroundMediaId
      ? media.find((m) => m.id === cal.backgroundMediaId)
      : undefined;
    return {
      ...cal,
      backgroundMediaUrl: bg?.url ?? null,
      upcomingCount: this.countUpcoming(cal.id, bookings),
      stagesCount: stages.filter((s) => s.calendarId === cal.id).length,
    };
  }

  async listCalendars(): Promise<BookingCalendar[]> {
    const bookings = this.readBookings();
    const media = this.readMedia();
    const stages = this.readStages();
    return this.readCalendars()
      .map((c) => this.decorateOwnerCalendar(c, bookings, media, stages))
      .sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
  }

  async saveCalendar(calendar: BookingCalendar): Promise<BookingCalendar> {
    const list = this.readCalendars();
    const now = new Date().toISOString();
    const cleanSlug = slugifyTitle(calendar.slug || calendar.title);
    const exists = list.find((c) => c.id === calendar.id);
    const saved: BookingCalendar = normalizeCalendar({
      ...calendar,
      slug: cleanSlug,
      gcCode: calendar.gcCode.trim().toUpperCase(),
      updatedAt: now,
      createdAt: exists?.createdAt ?? now,
    });
    const next = exists ? list.map((c) => (c.id === saved.id ? saved : c)) : [saved, ...list];
    this.writeCalendars(next);
    return this.decorateOwnerCalendar(saved, this.readBookings(), this.readMedia(), this.readStages());
  }

  async deleteCalendar(id: string): Promise<void> {
    this.writeCalendars(this.readCalendars().filter((c) => c.id !== id));
    this.writeBookings(this.readBookings().filter((b) => b.calendarId !== id));
    this.writeMedia(this.readMedia().filter((m) => m.calendarId !== id));
    this.writeStages(this.readStages().filter((s) => s.calendarId !== id));
  }

  async listBookings(calendarId: string, scope: 'upcoming' | 'all'): Promise<BookingRecord[]> {
    const nowMs = Date.now();
    const list = this.readBookings().filter((b) => b.calendarId === calendarId);
    if (scope === 'upcoming') {
      return list
        .filter(
          (b) =>
            (b.status === 'confirmed' || b.status === 'pending') &&
            new Date(b.slotEndAt).getTime() > nowMs
        )
        .sort((a, b) => a.slotStartAt.localeCompare(b.slotStartAt));
    }
    return list.sort((a, b) => b.slotStartAt.localeCompare(a.slotStartAt));
  }

  async ownerCancelBooking(calendarId: string, bookingId: string): Promise<BookingRecord> {
    const list = this.readBookings();
    const target = list.find((b) => b.calendarId === calendarId && b.id === bookingId);
    if (!target) throw new Error('Buchung nicht gefunden.');
    const updated: BookingRecord = {
      ...target,
      status: 'cancelled',
      cancelledAt: new Date().toISOString(),
      confirmToken: null,
    };
    this.writeBookings(list.map((b) => (b.id === updated.id ? updated : b)));
    return updated;
  }

  async maintenanceNotify(
    calendarId: string,
    payload: MaintenanceNotifyPayload
  ): Promise<MaintenanceNotifyResult> {
    const calendars = this.readCalendars();
    const cal = calendars.find((c) => c.id === calendarId);
    if (!cal) throw new Error('Terminkalender nicht gefunden.');

    const updatedCal: BookingCalendar = payload.setMaintenanceStatus
      ? {
          ...cal,
          status: 'maintenance',
          maintenanceNote: payload.message.trim(),
          updatedAt: new Date().toISOString(),
        }
      : cal;
    if (payload.setMaintenanceStatus) {
      this.writeCalendars(calendars.map((c) => (c.id === cal.id ? updatedCal : c)));
    }

    const nowMs = Date.now();
    const bookings = this.readBookings();
    let notifiedCount = 0;
    let cancelledCount = 0;

    const nextBookings = bookings.map((b) => {
      if (
        b.calendarId === cal.id &&
        b.status === 'confirmed' &&
        new Date(b.slotEndAt).getTime() > nowMs
      ) {
        if (b.playerEmail) notifiedCount += 1;
        if (payload.cancelUpcoming) {
          cancelledCount += 1;
          return {
            ...b,
            status: 'cancelled' as const,
            cancelledAt: new Date().toISOString(),
            confirmToken: null,
          };
        }
      }
      return b;
    });

    if (payload.cancelUpcoming) {
      this.writeBookings(nextBookings);
    }

    return {
      notifiedCount,
      cancelledCount,
      calendar: this.decorateOwnerCalendar(
        updatedCal,
        nextBookings,
        this.readMedia(),
        this.readStages()
      ),
    };
  }

  async listMedia(calendarId: string): Promise<CalendarMediaAsset[]> {
    return this.readMedia().filter((m) => m.calendarId === calendarId);
  }

  async uploadMedia(calendarId: string, file: File, label?: string): Promise<CalendarMediaAsset> {
    const mime = file.type || '';
    if (mime.toLowerCase().includes('svg') || file.name.toLowerCase().endsWith('.svg')) {
      throw new ApiError(422, 'SVG-Dateien sind aus Sicherheitsgründen nicht erlaubt.');
    }
    const url = await fileToDataUrl(file);
    const kind: 'image' | 'audio' = mime.startsWith('audio/') ? 'audio' : 'image';
    const item: CalendarMediaAsset = {
      id: `cmed_${Date.now().toString(36)}${randomToken(4)}`,
      calendarId,
      kind,
      label: label?.trim() || file.name.replace(/\.[^.]+$/, ''),
      mimeType: mime || (kind === 'audio' ? 'audio/mpeg' : 'image/png'),
      originalName: file.name,
      url,
      sizeBytes: file.size,
      createdAt: new Date().toISOString(),
    };
    this.writeMedia([item, ...this.readMedia()]);
    return item;
  }

  async deleteMedia(calendarId: string, mediaId: string): Promise<void> {
    this.writeMedia(
      this.readMedia().filter((m) => !(m.calendarId === calendarId && m.id === mediaId))
    );
    this.writeCalendars(
      this.readCalendars().map((c) =>
        c.id === calendarId && c.backgroundMediaId === mediaId
          ? { ...c, backgroundMediaId: null, backgroundMediaUrl: null }
          : c
      )
    );
    this.writeStages(
      this.readStages().map((s) =>
        s.calendarId === calendarId
          ? {
              ...s,
              backgroundMediaId: s.backgroundMediaId === mediaId ? null : s.backgroundMediaId,
              audioMediaId: s.audioMediaId === mediaId ? null : s.audioMediaId,
            }
          : s
      )
    );
  }

  async listStages(calendarId: string): Promise<CalendarStage[]> {
    const media = this.readMedia();
    return this.readStages()
      .filter((s) => s.calendarId === calendarId)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((s) => ({
        ...s,
        backgroundMediaUrl: s.backgroundMediaId
          ? media.find((m) => m.id === s.backgroundMediaId)?.url ?? null
          : null,
        audioMediaUrl: s.audioMediaId
          ? media.find((m) => m.id === s.audioMediaId)?.url ?? null
          : null,
      }));
  }

  async saveStage(calendarId: string, stage: CalendarStage): Promise<CalendarStage> {
    const list = this.readStages();
    const now = new Date().toISOString();
    const exists = list.find((s) => s.calendarId === calendarId && s.id === stage.id);
    const saved: CalendarStage = {
      ...stage,
      calendarId,
      title: stage.title.trim(),
      activationCode: stage.activationCode.trim(),
      updatedAt: now,
      createdAt: exists?.createdAt ?? now,
      viewsCount: exists?.viewsCount ?? stage.viewsCount ?? 0,
    };
    const next = exists ? list.map((s) => (s.id === saved.id ? saved : s)) : [...list, saved];
    this.writeStages(next);
    const media = this.readMedia();
    return {
      ...saved,
      backgroundMediaUrl: saved.backgroundMediaId
        ? media.find((m) => m.id === saved.backgroundMediaId)?.url ?? null
        : null,
      audioMediaUrl: saved.audioMediaId
        ? media.find((m) => m.id === saved.audioMediaId)?.url ?? null
        : null,
    };
  }

  async deleteStage(calendarId: string, stageId: string): Promise<void> {
    this.writeStages(
      this.readStages().filter((s) => !(s.calendarId === calendarId && s.id === stageId))
    );
  }

  async getPublicCalendar(
    slug: string,
    fromDate?: string,
    toDate?: string
  ): Promise<PublicCalendarView | null> {
    const cal = this.readCalendars().find((c) => c.slug === slug || c.id === slug);
    if (!cal) return null;

    const today = new Date();
    const from = fromDate ? parseLocalSlotDate(fromDate, '00:00') : today;
    const to = toDate
      ? parseLocalSlotDate(toDate, '23:59')
      : (() => {
          const d = new Date(from);
          d.setDate(d.getDate() + Math.min(62, cal.maxAdvanceDays));
          return d;
        })();

    const slots = computeLocalCalendarSlots(cal, this.readBookings(), from, to);

    return {
      calendar: toPublicCalendarInfo(cal, this.readMedia(), this.readStages()),
      slots,
    };
  }

  async createBooking(slug: string, payload: CreateBookingPayload): Promise<CreateBookingResult> {
    const cal = this.readCalendars().find((c) => c.slug === slug || c.id === slug);
    if (!cal) throw new Error('Terminkalender nicht gefunden.');
    if (!cal.bookingEnabled) {
      throw new ApiError(422, 'Für diesen Cache ist aktuell keine Terminbuchung aktiv.');
    }
    if (cal.status !== 'active') throw new Error('Dieser Kalender nimmt aktuell keine Buchungen an.');

    const bookings = this.readBookings();
    const dayDate = parseLocalSlotDate(payload.slotDate, '00:00');
    const slots = computeLocalCalendarSlots(cal, bookings, dayDate, dayDate);
    const slot = slots.find((s) => s.date === payload.slotDate && s.time === payload.slotTime);
    if (!slot || !slot.available) {
      throw new ApiError(
        slot?.reason === 'full' ? 409 : 422,
        slot?.reason === 'full'
          ? 'Dieser Zeitslot ist leider ausgebucht.'
          : 'Dieser Zeitslot ist nicht buchbar.'
      );
    }

    const startCode =
      cal.startCodeMode === 'none'
        ? null
        : cal.startCodeMode === 'fixed'
        ? cal.fixedStartCode || null
        : generateBookingStartCode(cal.startCodePrefix);

    const now = new Date();
    const pending = cal.requireEmailConfirm;
    const booking: BookingRecord = {
      id: `bk_${Date.now().toString(36)}${randomToken(4)}`,
      calendarId: cal.id,
      slotDate: payload.slotDate,
      slotTime: payload.slotTime,
      slotStartAt: slot.startAt,
      slotEndAt: slot.endAt,
      status: pending ? 'pending' : 'confirmed',
      playerName: payload.playerName.trim(),
      playerEmail: payload.playerEmail.trim().toLowerCase(),
      teamSize: payload.teamSize,
      note: payload.note?.trim() ?? '',
      locale: payload.locale,
      startCode,
      confirmToken: pending ? randomToken(24) : null,
      manageToken: randomToken(24),
      confirmedAt: pending ? null : now.toISOString(),
      expiresAt: pending
        ? new Date(now.getTime() + cal.pendingExpireMinutes * 60_000).toISOString()
        : null,
      createdAt: now.toISOString(),
    };

    this.writeBookings([...bookings, booking]);
    return { booking: toPlayerView(cal, booking), requiresEmailConfirm: pending };
  }

  async confirmBooking(slug: string, token: string): Promise<PlayerBookingView> {
    const cal = this.readCalendars().find((c) => c.slug === slug || c.id === slug);
    if (!cal) throw new Error('Terminkalender nicht gefunden.');

    const list = this.readBookings();
    const booking = list.find((b) => b.calendarId === cal.id && b.confirmToken === token);
    if (!booking) throw new ApiError(404, 'Ungültiger Bestätigungslink.');

    if (
      booking.status === 'pending' &&
      booking.expiresAt &&
      new Date(booking.expiresAt).getTime() <= Date.now()
    ) {
      const expired: BookingRecord = { ...booking, status: 'expired', confirmToken: null };
      this.writeBookings(list.map((b) => (b.id === expired.id ? expired : b)));
      throw new ApiError(410, 'Dieser Reservierungslink ist abgelaufen.');
    }

    const confirmed: BookingRecord = {
      ...booking,
      status: 'confirmed',
      confirmedAt: new Date().toISOString(),
      confirmToken: null,
      expiresAt: null,
    };
    this.writeBookings(list.map((b) => (b.id === confirmed.id ? confirmed : b)));
    return toPlayerView(cal, confirmed);
  }

  async getManagedBooking(slug: string, manageToken: string): Promise<PlayerBookingView | null> {
    const cal = this.readCalendars().find((c) => c.slug === slug || c.id === slug);
    if (!cal) return null;
    const booking = this.readBookings().find(
      (b) => b.calendarId === cal.id && b.manageToken === manageToken
    );
    return booking ? toPlayerView(cal, booking) : null;
  }

  async cancelManagedBooking(slug: string, manageToken: string): Promise<PlayerBookingView> {
    const cal = this.readCalendars().find((c) => c.slug === slug || c.id === slug);
    if (!cal) throw new Error('Terminkalender nicht gefunden.');
    const list = this.readBookings();
    const booking = list.find((b) => b.calendarId === cal.id && b.manageToken === manageToken);
    if (!booking) throw new ApiError(404, 'Buchung nicht gefunden.');

    const cancelled: BookingRecord = {
      ...booking,
      status: 'cancelled',
      cancelledAt: new Date().toISOString(),
      confirmToken: null,
    };
    this.writeBookings(list.map((b) => (b.id === cancelled.id ? cancelled : b)));
    return toPlayerView(cal, cancelled);
  }

  private buildLocalStageView(
    cal: BookingCalendar,
    stage: CalendarStage,
    accessCode?: string
  ): PublicStageView {
    const access = verifyLocalStageAccess(cal, this.readBookings(), stage, accessCode);
    const media = this.readMedia();
    const stages = this.readStages();
    const bgUrl = stage.backgroundMediaId
      ? media.find((m) => m.id === stage.backgroundMediaId)?.url ?? null
      : cal.backgroundMediaId
      ? media.find((m) => m.id === cal.backgroundMediaId)?.url ?? null
      : null;
    const audioUrl = stage.audioMediaId
      ? media.find((m) => m.id === stage.audioMediaId)?.url ?? null
      : null;

    if (access.allowed) {
      this.writeStages(
        stages.map((s) => (s.id === stage.id ? { ...s, viewsCount: (s.viewsCount ?? 0) + 1 } : s))
      );
    }

    return {
      id: stage.id,
      stageType: stage.stageType,
      title: stage.title,
      qrToken: stage.qrToken,
      locked: !access.allowed,
      lockReason: access.allowed ? null : access.reason === 'ok' ? null : access.reason,
      requireAccessCode: stage.requireAccessCode,
      body: access.allowed ? stage.body : '',
      spoilerText: access.allowed ? stage.spoilerText : '',
      backgroundMediaUrl: bgUrl,
      audioMediaUrl: access.allowed ? audioUrl : null,
      calendar: toPublicCalendarInfo(cal, media, stages),
    };
  }

  async getPublicStage(
    slug: string,
    token: string,
    accessCode?: string
  ): Promise<PublicStageView | null> {
    const cal = this.readCalendars().find((c) => c.slug === slug || c.id === slug);
    if (!cal) return null;
    const stage = this.readStages().find((s) => s.calendarId === cal.id && s.qrToken === token);
    if (!stage) return null;
    return this.buildLocalStageView(cal, stage, accessCode);
  }

  async lookupStageByCode(
    slug: string,
    stageCode: string,
    accessCode?: string
  ): Promise<PublicStageView> {
    const cal = this.readCalendars().find((c) => c.slug === slug || c.id === slug);
    if (!cal) throw new ApiError(404, 'Terminkalender nicht gefunden.');
    const trimmed = stageCode.trim();
    if (!trimmed) throw new ApiError(422, 'Bitte gib ein Codewort oder eine Nummer ein.');

    const stage = this.readStages().find((s) => {
      if (s.calendarId !== cal.id) return false;
      const expected = s.activationCode.trim();
      if (!expected) return false;
      return s.codeCaseSensitive
        ? expected === trimmed
        : expected.toLowerCase() === trimmed.toLowerCase();
    });
    if (!stage) throw new ApiError(404, 'Zu diesem Codewort wurde keine Station gefunden.');
    return this.buildLocalStageView(cal, stage, accessCode);
  }

  getIcsUrl(): string {
    return '';
  }

  getBadgeUrl(slug: string, lang: 'de' | 'en'): string {
    return `${window.location.origin}/api/book/${encodeURIComponent(slug)}/badge.svg?lang=${lang}`;
  }
}

class ApiCalendarRepository implements CalendarRepository {
  private readonly baseUrl = getApiBaseUrl();

  private authHeaders(extra?: Record<string, string>): Record<string, string> {
    const token = getAuthToken();
    return {
      Accept: 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...extra,
    };
  }

  async listCalendars(): Promise<BookingCalendar[]> {
    const res = await fetch(`${this.baseUrl}/calendars`, { headers: this.authHeaders() });
    if (!res.ok) throw await parseApiError(res);
    return ((await res.json()) as BookingCalendar[]).map(normalizeCalendar);
  }

  async saveCalendar(calendar: BookingCalendar): Promise<BookingCalendar> {
    const isExisting = Boolean(calendar.createdAt);
    const url = isExisting
      ? `${this.baseUrl}/calendars/${encodeURIComponent(calendar.id)}`
      : `${this.baseUrl}/calendars`;
    const res = await fetch(url, {
      method: isExisting ? 'PUT' : 'POST',
      headers: this.authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(calendar),
    });
    if (!res.ok) throw await parseApiError(res);
    return normalizeCalendar((await res.json()) as BookingCalendar);
  }

  async deleteCalendar(id: string): Promise<void> {
    const res = await fetch(`${this.baseUrl}/calendars/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: this.authHeaders(),
    });
    if (!res.ok && res.status !== 204) throw await parseApiError(res);
  }

  async listBookings(calendarId: string, scope: 'upcoming' | 'all'): Promise<BookingRecord[]> {
    const res = await fetch(
      `${this.baseUrl}/calendars/${encodeURIComponent(calendarId)}/bookings?scope=${scope}`,
      { headers: this.authHeaders() }
    );
    if (!res.ok) throw await parseApiError(res);
    const data = (await res.json()) as { bookings: BookingRecord[] };
    return data.bookings;
  }

  async ownerCancelBooking(
    calendarId: string,
    bookingId: string,
    reason?: string
  ): Promise<BookingRecord> {
    const res = await fetch(
      `${this.baseUrl}/calendars/${encodeURIComponent(calendarId)}/bookings/${encodeURIComponent(bookingId)}/cancel`,
      {
        method: 'POST',
        headers: this.authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ reason: reason ?? '' }),
      }
    );
    if (!res.ok) throw await parseApiError(res);
    return (await res.json()) as BookingRecord;
  }

  async maintenanceNotify(
    calendarId: string,
    payload: MaintenanceNotifyPayload
  ): Promise<MaintenanceNotifyResult> {
    const res = await fetch(
      `${this.baseUrl}/calendars/${encodeURIComponent(calendarId)}/maintenance-notify`,
      {
        method: 'POST',
        headers: this.authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      }
    );
    if (!res.ok) throw await parseApiError(res);
    const data = (await res.json()) as MaintenanceNotifyResult;
    return { ...data, calendar: normalizeCalendar(data.calendar) };
  }

  async listMedia(calendarId: string): Promise<CalendarMediaAsset[]> {
    const res = await fetch(`${this.baseUrl}/calendars/${encodeURIComponent(calendarId)}/media`, {
      headers: this.authHeaders(),
    });
    if (!res.ok) throw await parseApiError(res);
    const data = (await res.json()) as { media: CalendarMediaAsset[] };
    return data.media;
  }

  async uploadMedia(calendarId: string, file: File, label?: string): Promise<CalendarMediaAsset> {
    const form = new FormData();
    form.append('file', file);
    if (label) form.append('label', label);
    const res = await fetch(`${this.baseUrl}/calendars/${encodeURIComponent(calendarId)}/media`, {
      method: 'POST',
      headers: this.authHeaders(),
      body: form,
    });
    if (!res.ok) throw await parseApiError(res);
    return (await res.json()) as CalendarMediaAsset;
  }

  async deleteMedia(calendarId: string, mediaId: string): Promise<void> {
    const res = await fetch(
      `${this.baseUrl}/calendars/${encodeURIComponent(calendarId)}/media/${encodeURIComponent(mediaId)}`,
      { method: 'DELETE', headers: this.authHeaders() }
    );
    if (!res.ok && res.status !== 204) throw await parseApiError(res);
  }

  async listStages(calendarId: string): Promise<CalendarStage[]> {
    const res = await fetch(`${this.baseUrl}/calendars/${encodeURIComponent(calendarId)}/stages`, {
      headers: this.authHeaders(),
    });
    if (!res.ok) throw await parseApiError(res);
    const data = (await res.json()) as { stages: CalendarStage[] };
    return data.stages;
  }

  async saveStage(calendarId: string, stage: CalendarStage): Promise<CalendarStage> {
    const isExisting = Boolean(stage.createdAt);
    const url = isExisting
      ? `${this.baseUrl}/calendars/${encodeURIComponent(calendarId)}/stages/${encodeURIComponent(stage.id)}`
      : `${this.baseUrl}/calendars/${encodeURIComponent(calendarId)}/stages`;
    const res = await fetch(url, {
      method: isExisting ? 'PUT' : 'POST',
      headers: this.authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(stage),
    });
    if (!res.ok) throw await parseApiError(res);
    return (await res.json()) as CalendarStage;
  }

  async deleteStage(calendarId: string, stageId: string): Promise<void> {
    const res = await fetch(
      `${this.baseUrl}/calendars/${encodeURIComponent(calendarId)}/stages/${encodeURIComponent(stageId)}`,
      { method: 'DELETE', headers: this.authHeaders() }
    );
    if (!res.ok && res.status !== 204) throw await parseApiError(res);
  }

  async getPublicCalendar(
    slug: string,
    fromDate?: string,
    toDate?: string
  ): Promise<PublicCalendarView | null> {
    const params = new URLSearchParams();
    if (fromDate) params.set('from', fromDate);
    if (toDate) params.set('to', toDate);
    else if (fromDate) params.set('to', formatDateISO(new Date(Date.now() + 30 * 86400_000)));
    const qs = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`${this.baseUrl}/book/${encodeURIComponent(slug)}${qs}`, {
      headers: { Accept: 'application/json' },
    });
    if (res.status === 404) return null;
    if (!res.ok) throw await parseApiError(res);
    return (await res.json()) as PublicCalendarView;
  }

  async createBooking(slug: string, payload: CreateBookingPayload): Promise<CreateBookingResult> {
    const res = await fetch(`${this.baseUrl}/book/${encodeURIComponent(slug)}`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw await parseApiError(res);
    return (await res.json()) as CreateBookingResult;
  }

  async confirmBooking(slug: string, token: string): Promise<PlayerBookingView> {
    const res = await fetch(`${this.baseUrl}/book/${encodeURIComponent(slug)}/confirm`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    if (!res.ok) throw await parseApiError(res);
    const data = (await res.json()) as { booking: PlayerBookingView };
    return data.booking;
  }

  async getManagedBooking(slug: string, manageToken: string): Promise<PlayerBookingView | null> {
    const res = await fetch(
      `${this.baseUrl}/book/${encodeURIComponent(slug)}/manage/${encodeURIComponent(manageToken)}`,
      { headers: { Accept: 'application/json' } }
    );
    if (res.status === 404) return null;
    if (!res.ok) throw await parseApiError(res);
    const data = (await res.json()) as { booking: PlayerBookingView };
    return data.booking;
  }

  async cancelManagedBooking(slug: string, manageToken: string): Promise<PlayerBookingView> {
    const res = await fetch(`${this.baseUrl}/book/${encodeURIComponent(slug)}/cancel`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ manageToken }),
    });
    if (!res.ok) throw await parseApiError(res);
    const data = (await res.json()) as { booking: PlayerBookingView };
    return data.booking;
  }

  async getPublicStage(
    slug: string,
    token: string,
    accessCode?: string
  ): Promise<PublicStageView | null> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (accessCode?.trim()) headers['X-Access-Code'] = accessCode.trim();
    const res = await fetch(
      `${this.baseUrl}/book/${encodeURIComponent(slug)}/stage/${encodeURIComponent(token)}`,
      { headers }
    );
    if (res.status === 404) return null;
    if (!res.ok) throw await parseApiError(res);
    return (await res.json()) as PublicStageView;
  }

  async lookupStageByCode(
    slug: string,
    stageCode: string,
    accessCode?: string
  ): Promise<PublicStageView> {
    const res = await fetch(`${this.baseUrl}/book/${encodeURIComponent(slug)}/stage-lookup`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ stageCode: stageCode.trim(), accessCode: accessCode?.trim() || '' }),
    });
    if (!res.ok) throw await parseApiError(res);
    return (await res.json()) as PublicStageView;
  }

  getIcsUrl(slug: string, manageToken: string): string {
    return `${this.baseUrl}/book/${encodeURIComponent(slug)}/ics/${encodeURIComponent(manageToken)}`;
  }

  getBadgeUrl(slug: string, lang: 'de' | 'en'): string {
    const absBase = this.baseUrl.startsWith('http')
      ? this.baseUrl
      : `${window.location.origin}${this.baseUrl}`;
    return `${absBase}/book/${encodeURIComponent(slug)}/badge.svg?lang=${lang}`;
  }
}

export const calendarRepository: CalendarRepository = isApiMode()
  ? new ApiCalendarRepository()
  : new LocalCalendarRepository();
