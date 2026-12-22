import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildBadgeSvgDataUrl,
  buildIcsContent,
  computeLocalCalendarSlots,
  createEmptyCalendar,
  createEmptyStage,
  formatDateISO,
  generateSlotTimes,
  isOpenAccessWindowActive,
  renderEmailTemplate,
  verifyLocalStageAccess,
  type BookingRecord,
} from '../calendarUtils';

describe('calendarUtils', () => {
  it('generates slot times at given interval', () => {
    expect(generateSlotTimes('18:00', '21:00', 60)).toEqual(['18:00', '19:00', '20:00', '21:00']);
    expect(generateSlotTimes('18:00', '19:30', 30)).toEqual(['18:00', '18:30', '19:00', '19:30']);
    expect(generateSlotTimes('22:00', '18:00', 60)).toEqual([]);
  });

  it('computes availability respecting weekdays, blocked dates, lead time, horizon, capacity, and maintenance', () => {
    const now = new Date(2026, 11, 22, 10, 0, 0); // 2026-12-22 10:00 (Tuesday)
    const blockedDay = '2026-12-23';
    const openDay = '2026-12-24';

    const cal = createEmptyCalendar('Nachtcache Eule');
    cal.maxTeamsPerSlot = 1;
    cal.minLeadHours = 3;
    cal.maxAdvanceDays = 5;
    cal.schedule = {
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      slotTimes: ['12:00', '18:00'],
      blockedDates: [blockedDay],
    };

    const existingBooking: BookingRecord = {
      id: 'bk_1',
      calendarId: cal.id,
      slotDate: openDay,
      slotTime: '18:00',
      slotStartAt: new Date(2026, 11, 24, 18, 0, 0).toISOString(),
      slotEndAt: new Date(2026, 11, 24, 19, 0, 0).toISOString(),
      status: 'confirmed',
      playerName: 'Team A',
      playerEmail: 'a@example.de',
      teamSize: 2,
      note: '',
      locale: 'de',
      startCode: 'CB-1234',
    };

    const slots = computeLocalCalendarSlots(
      cal,
      [existingBooking],
      new Date(2026, 11, 22),
      new Date(2026, 11, 29),
      now
    );

    const leadSlot = slots.find((s) => s.date === '2026-12-22' && s.time === '12:00')!;
    expect(leadSlot.available).toBe(false);
    expect(leadSlot.reason).toBe('lead_time');

    const blockedSlot = slots.find((s) => s.date === blockedDay && s.time === '18:00')!;
    expect(blockedSlot.available).toBe(false);
    expect(blockedSlot.reason).toBe('blocked');

    const fullSlot = slots.find((s) => s.date === openDay && s.time === '18:00')!;
    expect(fullSlot.available).toBe(false);
    expect(fullSlot.reason).toBe('full');

    const freeSlot = slots.find((s) => s.date === openDay && s.time === '12:00')!;
    expect(freeSlot.available).toBe(true);

    const beyondSlot = slots.find((s) => s.date === '2026-12-29' && s.time === '12:00')!;
    expect(beyondSlot.available).toBe(false);
    expect(beyondSlot.reason).toBe('beyond_horizon');

    const maintSlots = computeLocalCalendarSlots(
      { ...cal, status: 'maintenance' },
      [],
      new Date(2026, 11, 24),
      new Date(2026, 11, 24),
      now
    );
    expect(maintSlots.every((s) => !s.available && s.reason === 'maintenance')).toBe(true);
  });

  it('generates valid escaped RFC-5545 .ics content and toggles start code inclusion', () => {
    const cal = createEmptyCalendar('Wald, Nebel; Eule');
    cal.gcCode = 'GC99999';
    cal.meetingPoint = 'Parkplatz Nord';
    const booking = {
      id: 'bk_ics',
      slotStartAt: '2026-12-25T17:00:00.000Z',
      slotEndAt: '2026-12-25T18:00:00.000Z',
      playerName: 'Tester',
      teamSize: 3,
      locale: 'de' as const,
      startCode: 'CB-ABCD',
      manageToken: 'tok_xyz',
    };

    const withCode = buildIcsContent(cal, booking, true);
    expect(withCode).toContain('BEGIN:VCALENDAR');
    expect(withCode).toContain('DTSTART:20261225T170000Z');
    expect(withCode).toContain('SUMMARY:GC99999 – Wald\\, Nebel\\; Eule');
    expect(withCode).toContain('LOCATION:Parkplatz Nord');
    expect(withCode).toContain('CB-ABCD');
    expect(withCode).toContain('END:VCALENDAR');

    const withoutCode = buildIcsContent(cal, booking, false);
    expect(withoutCode).not.toContain('CB-ABCD');
  });

  it('builds safe SVG badge data URL', () => {
    const url = buildBadgeSvgDataUrl(
      { gcCode: 'GC<1>', title: 'Test', status: 'maintenance' },
      'Ignored',
      'de'
    );
    expect(url.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true);
    const decoded = decodeURIComponent(url.split(',')[1]);
    expect(decoded).toContain('GC&lt;1&gt;');
    expect(decoded).toContain('Wartung');
  });

  it('renders email templates and checks open-access windows including overnight', () => {
    expect(
      renderEmailTemplate('Hallo {{team}} am {{datum}} ({{unknown}})', {
        team: 'Eule',
        datum: '24.12.',
      })
    ).toBe('Hallo Eule am 24.12. ({{unknown}})');

    const overnight = {
      enabled: true,
      generalCode: 'NACHT',
      startDate: '2026-12-01',
      endDate: '2026-12-31',
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      startTime: '20:00',
      endTime: '05:00',
      note: '',
    };
    expect(isOpenAccessWindowActive(overnight, new Date(2026, 11, 22, 22, 0))).toBe(true);
    expect(isOpenAccessWindowActive(overnight, new Date(2026, 11, 22, 3, 0))).toBe(true);
    expect(isOpenAccessWindowActive(overnight, new Date(2026, 11, 22, 12, 0))).toBe(false);
    expect(isOpenAccessWindowActive(overnight, new Date(2027, 0, 2, 22, 0))).toBe(false);
  });

  it('verifies stage access with open-access code and booking start code', () => {
    const now = new Date(2026, 11, 22, 21, 0);
    const cal = createEmptyCalendar('Stage Test');
    cal.openAccess = {
      enabled: true,
      generalCode: 'OPEN24',
      startDate: '',
      endDate: '',
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      startTime: '20:00',
      endTime: '23:00',
      note: '',
    };
    const stage = { ...createEmptyStage(cal.id, 'waypoint'), requireAccessCode: true };
    const booking: BookingRecord = {
      id: 'bk_ok',
      calendarId: cal.id,
      slotDate: '2026-12-22',
      slotTime: '21:00',
      slotStartAt: new Date(2026, 11, 22, 21, 0).toISOString(),
      slotEndAt: new Date(2026, 11, 22, 22, 0).toISOString(),
      status: 'confirmed',
      playerName: 'Team',
      playerEmail: 't@example.de',
      teamSize: 2,
      note: '',
      locale: 'de',
      startCode: 'CB-9999',
    };

    expect(verifyLocalStageAccess(cal, [booking], { ...stage, requireAccessCode: false }, '', now).allowed).toBe(true);
    expect(verifyLocalStageAccess(cal, [booking], stage, '', now)).toEqual({
      allowed: false,
      reason: 'access_code_required',
    });
    expect(verifyLocalStageAccess(cal, [booking], stage, 'open24', now).allowed).toBe(true);
    expect(verifyLocalStageAccess(cal, [booking], stage, 'OPEN24', new Date(2026, 11, 22, 12, 0))).toEqual({
      allowed: false,
      reason: 'outside_window',
    });
    expect(verifyLocalStageAccess(cal, [booking], stage, 'CB-9999', now).allowed).toBe(true);
    expect(verifyLocalStageAccess(cal, [booking], stage, 'WRONG', now)).toEqual({
      allowed: false,
      reason: 'invalid_code',
    });
  });
});

describe('LocalCalendarRepository', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('supports create, double-opt-in booking, overbooking block, confirm, cancel, and maintenance notify', async () => {
    const { calendarRepository } = await import('../../storage/calendarRepository');
    const future = new Date();
    future.setDate(future.getDate() + 3);
    const futureDate = formatDateISO(future);

    const cal = await calendarRepository.saveCalendar({
      ...createEmptyCalendar('Test Kalender'),
      slug: 'test-kal',
      maxTeamsPerSlot: 1,
      minLeadHours: 1,
      schedule: {
        weekdays: [0, 1, 2, 3, 4, 5, 6],
        slotTimes: ['19:00', '21:00'],
        blockedDates: [],
      },
      requireEmailConfirm: true,
      startCodeMode: 'per_booking',
      startCodeDelivery: 'immediate',
    });

    const res = await calendarRepository.createBooking(cal.slug, {
      slotDate: futureDate,
      slotTime: '19:00',
      playerName: 'Team Alpha',
      playerEmail: 'alpha@example.de',
      teamSize: 2,
      locale: 'de',
      privacyAccepted: true,
    });
    expect(res.requiresEmailConfirm).toBe(true);
    expect(res.booking.status).toBe('pending');
    expect(res.booking.startCode).toBeNull();

    // Overbooking while pending must fail
    await expect(
      calendarRepository.createBooking(cal.slug, {
        slotDate: futureDate,
        slotTime: '19:00',
        playerName: 'Team Beta',
        playerEmail: 'beta@example.de',
        teamSize: 2,
        locale: 'de',
        privacyAccepted: true,
      })
    ).rejects.toThrow();

    // Confirm reveals start code
    const confirmed = await calendarRepository.confirmBooking(
      cal.slug,
      res.booking.confirmToken!
    );
    expect(confirmed.status).toBe('confirmed');
    expect(confirmed.startCode).toMatch(/^CB-[A-Z0-9]{4}$/);

    // Maintenance broadcast notifies & optionally cancels + flips status
    const maint = await calendarRepository.maintenanceNotify(cal.id, {
      message: 'Wartung Station 2',
      setMaintenanceStatus: true,
      cancelUpcoming: true,
    });
    expect(maint.notifiedCount).toBe(1);
    expect(maint.cancelledCount).toBe(1);
    expect(maint.calendar.status).toBe('maintenance');

    // Stages CRUD, codeword lookup, view counter, and lock protection
    const stage = await calendarRepository.saveStage(cal.id, {
      ...createEmptyStage(cal.id, 'hint'),
      title: 'Station 3 Hilfe',
      body: 'Geheimes Versteck unter der Wurzel',
      spoilerText: 'Rechts am Stein',
      activationCode: 'EULE3',
      codeCaseSensitive: false,
      requireAccessCode: true,
    });

    // Locked lookup must not leak body/spoiler
    const lockedRes = await calendarRepository.lookupStageByCode(cal.slug, 'eule3', '');
    expect(lockedRes.locked).toBe(true);
    expect(lockedRes.body).toBe('');
    expect(lockedRes.spoilerText).toBe('');

    // Enable open access window without code and re-fetch via QR token
    await calendarRepository.saveCalendar({
      ...cal,
      bookingEnabled: false,
      openAccess: {
        enabled: true,
        generalCode: '',
        startDate: '',
        endDate: '',
        weekdays: [0, 1, 2, 3, 4, 5, 6],
        startTime: '00:00',
        endTime: '23:59',
        note: 'Immer offen',
      },
    });
    const unlocked = await calendarRepository.getPublicStage(cal.slug, stage.qrToken);
    expect(unlocked?.locked).toBe(false);
    expect(unlocked?.body).toBe('Geheimes Versteck unter der Wurzel');
    expect(unlocked?.spoilerText).toBe('Rechts am Stein');

    const stagesAfter = await calendarRepository.listStages(cal.id);
    expect(stagesAfter[0].viewsCount).toBe(1);

    // Booking disabled rejects new reservations
    await expect(
      calendarRepository.createBooking(cal.slug, {
        slotDate: futureDate,
        slotTime: '21:00',
        playerName: 'Late',
        playerEmail: 'late@example.de',
        teamSize: 1,
        locale: 'de',
        privacyAccepted: true,
      })
    ).rejects.toThrow();
  });
});
