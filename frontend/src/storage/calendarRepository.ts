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
  parseLocalSlotDate,
  type BookingCalendar,
  type BookingRecord,
  type CreateBookingPayload,
  type CreateBookingResult,
  type MaintenanceNotifyPayload,
  type MaintenanceNotifyResult,
  type PlayerBookingView,
  type PublicCalendarView,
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

  // Public player endpoints
  getPublicCalendar(slug: string, fromDate?: string, toDate?: string): Promise<PublicCalendarView | null>;
  createBooking(slug: string, payload: CreateBookingPayload): Promise<CreateBookingResult>;
  confirmBooking(slug: string, token: string): Promise<PlayerBookingView>;
  getManagedBooking(slug: string, manageToken: string): Promise<PlayerBookingView | null>;
  cancelManagedBooking(slug: string, manageToken: string): Promise<PlayerBookingView>;
  getIcsUrl(slug: string, manageToken: string): string;
  getBadgeUrl(slug: string, lang: 'de' | 'en'): string;
}

const CALENDARS_KEY = 'cachebuilder:calendars:v1';
const BOOKINGS_KEY = 'cachebuilder:bookings:v1';

function randomToken(len = 24): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  for (let i = 0; i < len; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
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
      return Array.isArray(parsed) ? (parsed as BookingCalendar[]) : [];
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

  private countUpcoming(calId: string, bookings: BookingRecord[]): number {
    const nowMs = Date.now();
    return bookings.filter(
      (b) =>
        b.calendarId === calId &&
        b.status === 'confirmed' &&
        new Date(b.slotEndAt).getTime() > nowMs
    ).length;
  }

  async listCalendars(): Promise<BookingCalendar[]> {
    const bookings = this.readBookings();
    return this.readCalendars()
      .map((c) => ({ ...c, upcomingCount: this.countUpcoming(c.id, bookings) }))
      .sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
  }

  async saveCalendar(calendar: BookingCalendar): Promise<BookingCalendar> {
    const list = this.readCalendars();
    const now = new Date().toISOString();
    const cleanSlug = slugifyTitle(calendar.slug || calendar.title);
    const exists = list.find((c) => c.id === calendar.id);
    const saved: BookingCalendar = {
      ...calendar,
      slug: cleanSlug,
      gcCode: calendar.gcCode.trim().toUpperCase(),
      updatedAt: now,
      createdAt: exists?.createdAt ?? now,
    };
    const next = exists
      ? list.map((c) => (c.id === saved.id ? saved : c))
      : [saved, ...list];
    this.writeCalendars(next);
    return { ...saved, upcomingCount: this.countUpcoming(saved.id, this.readBookings()) };
  }

  async deleteCalendar(id: string): Promise<void> {
    this.writeCalendars(this.readCalendars().filter((c) => c.id !== id));
    this.writeBookings(this.readBookings().filter((b) => b.calendarId !== id));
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
      ? { ...cal, status: 'maintenance', maintenanceNote: payload.message.trim(), updatedAt: new Date().toISOString() }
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
      calendar: { ...updatedCal, upcomingCount: this.countUpcoming(cal.id, nextBookings) },
    };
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
      calendar: {
        id: cal.id,
        slug: cal.slug,
        title: cal.title,
        gcCode: cal.gcCode,
        description: cal.description,
        meetingPoint: cal.meetingPoint,
        timezone: cal.timezone,
        status: cal.status,
        maintenanceNote: cal.maintenanceNote,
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
      },
      slots,
    };
  }

  async createBooking(slug: string, payload: CreateBookingPayload): Promise<CreateBookingResult> {
    const cal = this.readCalendars().find((c) => c.slug === slug || c.id === slug);
    if (!cal) throw new Error('Terminkalender nicht gefunden.');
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

    if (booking.status === 'pending' && booking.expiresAt && new Date(booking.expiresAt).getTime() <= Date.now()) {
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
    return (await res.json()) as BookingCalendar[];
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
    return (await res.json()) as BookingCalendar;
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
    return (await res.json()) as MaintenanceNotifyResult;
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
