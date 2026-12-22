import type { PowSolution } from '../auth/authClient';
import { slugifyTitle } from './schema';

export type CalendarStatus = 'active' | 'maintenance' | 'paused';
export type CalendarStageType = 'start' | 'waypoint' | 'hint' | 'final';
export type StartCodeMode = 'none' | 'fixed' | 'per_booking';
export type StartCodeDelivery = 'immediate' | 'before_slot';
export type BookingStatus = 'pending' | 'confirmed' | 'cancelled' | 'expired';
export type StageLockReason = 'access_code_required' | 'invalid_code' | 'outside_window';
export type SlotUnavailableReason =
  | 'ok'
  | 'full'
  | 'blocked'
  | 'past'
  | 'lead_time'
  | 'beyond_horizon'
  | 'paused'
  | 'maintenance';

export interface CalendarCustomTexts {
  intro: string;
  rules: string;
  confirmation: string;
  footer: string;
}

export interface EmailTemplateEntry {
  subject: string;
  body: string;
}

export interface CalendarEmailTemplates {
  confirm: EmailTemplateEntry;
  confirmed: EmailTemplateEntry;
  reminder: EmailTemplateEntry;
  startCode: EmailTemplateEntry;
  cancel: EmailTemplateEntry;
}

export interface CalendarOpenAccess {
  enabled: boolean;
  generalCode: string;
  startDate: string;
  endDate: string;
  weekdays: number[];
  startTime: string;
  endTime: string;
  note: string;
}

export interface PublicOpenAccessInfo {
  enabled: boolean;
  activeNow: boolean;
  requiresCode: boolean;
  startDate: string;
  endDate: string;
  weekdays: number[];
  startTime: string;
  endTime: string;
  note: string;
}

export interface CalendarMediaAsset {
  id: string;
  calendarId: string;
  kind: 'image' | 'audio';
  label: string;
  mimeType: string;
  originalName: string;
  url: string;
  sizeBytes: number;
  createdAt?: string;
}

export interface CalendarStage {
  id: string;
  calendarId: string;
  stageType: CalendarStageType;
  sortOrder: number;
  title: string;
  body: string;
  spoilerText: string;
  qrToken: string;
  activationCode: string;
  codeCaseSensitive: boolean;
  requireAccessCode: boolean;
  backgroundMediaId?: string | null;
  backgroundMediaUrl?: string | null;
  audioMediaId?: string | null;
  audioMediaUrl?: string | null;
  viewsCount: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface PublicStageView {
  id: string;
  stageType: CalendarStageType;
  title: string;
  qrToken: string;
  locked: boolean;
  lockReason: StageLockReason | null;
  requireAccessCode: boolean;
  body: string;
  spoilerText: string;
  backgroundMediaUrl?: string | null;
  audioMediaUrl?: string | null;
  calendar: PublicCalendarInfo;
}

export interface CalendarSchedule {
  weekdays: number[]; // 0 = Sun .. 6 = Sat
  slotTimes: string[]; // "HH:MM"
  blockedDates: string[]; // "YYYY-MM-DD"
}

export interface BookingCalendar {
  id: string;
  ownerId?: number;
  gameId?: string | null;
  slug: string;
  title: string;
  gcCode: string;
  description: string;
  meetingPoint: string;
  timezone: string;
  status: CalendarStatus;
  bookingEnabled: boolean;
  maintenanceNote: string;
  customTexts: CalendarCustomTexts;
  emailTemplates: CalendarEmailTemplates;
  backgroundMediaId?: string | null;
  backgroundMediaUrl?: string | null;
  openAccess: CalendarOpenAccess;
  slotDurationMinutes: number;
  bufferMinutes: number;
  maxTeamsPerSlot: number;
  maxPersonsPerTeam: number;
  minLeadHours: number;
  maxAdvanceDays: number;
  schedule: CalendarSchedule;
  startCodeMode: StartCodeMode;
  fixedStartCode: string;
  startCodePrefix: string;
  startCodeDelivery: StartCodeDelivery;
  startCodeHoursBefore: number;
  requireEmailConfirm: boolean;
  pendingExpireMinutes: number;
  reminderHoursBefore: number;
  retentionDays: number;
  upcomingCount?: number;
  stagesCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface PublicCalendarInfo {
  id: string;
  slug: string;
  title: string;
  gcCode: string;
  description: string;
  meetingPoint: string;
  timezone: string;
  status: CalendarStatus;
  bookingEnabled: boolean;
  maintenanceNote: string;
  customTexts: CalendarCustomTexts;
  backgroundMediaUrl?: string | null;
  hasStages: boolean;
  hasCodewordStages: boolean;
  openAccess: PublicOpenAccessInfo;
  slotDurationMinutes: number;
  maxTeamsPerSlot: number;
  maxPersonsPerTeam: number;
  minLeadHours: number;
  maxAdvanceDays: number;
  hasStartCode: boolean;
  startCodeDelivery: StartCodeDelivery;
  startCodeHoursBefore: number;
  requireEmailConfirm: boolean;
  pendingExpireMinutes: number;
  reminderHoursBefore: number;
  retentionDays: number;
  linkedGameSlug?: string | null;
}

export interface CalendarSlot {
  date: string; // "YYYY-MM-DD"
  time: string; // "HH:MM"
  startAt: string;
  endAt: string;
  bookedCount: number;
  maxTeams: number;
  available: boolean;
  reason: SlotUnavailableReason;
}

export interface BookingRecord {
  id: string;
  calendarId: string;
  slotDate: string;
  slotTime: string;
  slotStartAt: string;
  slotEndAt: string;
  status: BookingStatus;
  playerName: string;
  playerEmail: string;
  teamSize: number;
  note: string;
  locale: 'de' | 'en';
  startCode: string | null;
  confirmToken?: string | null;
  manageToken?: string;
  confirmedAt?: string | null;
  cancelledAt?: string | null;
  expiresAt?: string | null;
  reminderSentAt?: string | null;
  startCodeSentAt?: string | null;
  anonymizedAt?: string | null;
  createdAt?: string;
}

export interface PlayerBookingView {
  id: string;
  calendarSlug: string;
  calendarTitle: string;
  gcCode: string;
  meetingPoint: string;
  slotDate: string;
  slotTime: string;
  slotStartAt: string;
  slotEndAt: string;
  status: BookingStatus;
  playerName: string;
  teamSize: number;
  startCode: string | null;
  startCodePending: boolean;
  startCodeHoursBefore: number;
  manageToken: string;
  confirmToken?: string | null;
  confirmedAt?: string | null;
  cancelledAt?: string | null;
  expiresAt?: string | null;
}

export interface PublicCalendarView {
  calendar: PublicCalendarInfo;
  slots: CalendarSlot[];
}

export interface CreateBookingPayload {
  slotDate: string;
  slotTime: string;
  playerName: string;
  playerEmail: string;
  teamSize: number;
  note?: string;
  locale: 'de' | 'en';
  privacyAccepted: boolean;
  captcha?: PowSolution | null;
  website?: string;
}

export interface CreateBookingResult {
  booking: PlayerBookingView;
  requiresEmailConfirm: boolean;
}

export interface MaintenanceNotifyPayload {
  message: string;
  setMaintenanceStatus: boolean;
  cancelUpcoming: boolean;
}

export interface MaintenanceNotifyResult {
  notifiedCount: number;
  cancelledCount: number;
  calendar: BookingCalendar;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateBookingStartCode(prefix = 'CB'): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9]/g, '').toUpperCase() || 'CB';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return `${cleanPrefix}-${suffix}`;
}

export function createEmptyCustomTexts(): CalendarCustomTexts {
  return { intro: '', rules: '', confirmation: '', footer: '' };
}

export function createEmptyEmailTemplates(): CalendarEmailTemplates {
  return {
    confirm: { subject: '', body: '' },
    confirmed: { subject: '', body: '' },
    reminder: { subject: '', body: '' },
    startCode: { subject: '', body: '' },
    cancel: { subject: '', body: '' },
  };
}

export function createEmptyOpenAccess(): CalendarOpenAccess {
  return {
    enabled: false,
    generalCode: '',
    startDate: '',
    endDate: '',
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    startTime: '08:00',
    endTime: '22:00',
    note: '',
  };
}

export function createEmptyStage(
  calendarId: string,
  stageType: CalendarStageType = 'waypoint',
  sortOrder = 0
): CalendarStage {
  const rand = Math.random().toString(36).slice(2, 8);
  const token = `${Date.now().toString(36)}${rand}${Math.random().toString(36).slice(2, 6)}`.slice(0, 16);
  const defaultTitle =
    stageType === 'start'
      ? 'Startstage'
      : stageType === 'final'
      ? 'Finalstage'
      : stageType === 'hint'
      ? 'Hilfestation'
      : 'Zwischenstation';
  return {
    id: `stg_${Date.now().toString(36)}${rand}`,
    calendarId,
    stageType,
    sortOrder,
    title: defaultTitle,
    body: '',
    spoilerText: '',
    qrToken: token,
    activationCode: '',
    codeCaseSensitive: false,
    requireAccessCode: false,
    backgroundMediaId: null,
    backgroundMediaUrl: null,
    audioMediaId: null,
    audioMediaUrl: null,
    viewsCount: 0,
  };
}

export function createEmptyCalendar(title = 'Neuer Cache-Terminkalender'): BookingCalendar {
  const rand = Math.random().toString(36).slice(2, 6);
  return {
    id: `cal_${Date.now().toString(36)}${rand}`,
    slug: `${slugifyTitle(title)}-${rand}`,
    title,
    gcCode: '',
    gameId: null,
    description: '',
    meetingPoint: '',
    timezone: 'Europe/Berlin',
    status: 'active',
    bookingEnabled: true,
    maintenanceNote: '',
    customTexts: createEmptyCustomTexts(),
    emailTemplates: createEmptyEmailTemplates(),
    backgroundMediaId: null,
    backgroundMediaUrl: null,
    openAccess: createEmptyOpenAccess(),
    slotDurationMinutes: 60,
    bufferMinutes: 0,
    maxTeamsPerSlot: 1,
    maxPersonsPerTeam: 6,
    minLeadHours: 2,
    maxAdvanceDays: 30,
    schedule: {
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      slotTimes: ['18:00', '19:30', '21:00'],
      blockedDates: [],
    },
    startCodeMode: 'per_booking',
    fixedStartCode: '',
    startCodePrefix: 'CB',
    startCodeDelivery: 'immediate',
    startCodeHoursBefore: 2,
    requireEmailConfirm: true,
    pendingExpireMinutes: 30,
    reminderHoursBefore: 24,
    retentionDays: 30,
    upcomingCount: 0,
  };
}

export function generateSlotTimes(
  startHHMM: string,
  endHHMM: string,
  stepMinutes: number
): string[] {
  if (!/^\d{2}:\d{2}$/.test(startHHMM) || !/^\d{2}:\d{2}$/.test(endHHMM)) {
    return [];
  }
  const step = Math.max(15, Math.min(720, Math.round(stepMinutes)));
  const [sh, sm] = startHHMM.split(':').map(Number);
  const [eh, em] = endHHMM.split(':').map(Number);
  const startMin = sh * 60 + sm;
  const endMin = eh * 60 + em;
  if (startMin > endMin) return [];

  const result: string[] = [];
  for (let m = startMin; m <= endMin; m += step) {
    const hh = String(Math.floor(m / 60)).padStart(2, '0');
    const mm = String(m % 60).padStart(2, '0');
    result.push(`${hh}:${mm}`);
  }
  return result;
}

export function formatDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalSlotDate(dateStr: string, timeStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0);
}

export function computeLocalCalendarSlots(
  calendar: BookingCalendar,
  bookings: BookingRecord[],
  fromDate: Date,
  toDate: Date,
  now: Date = new Date()
): CalendarSlot[] {
  const weekdays = new Set(calendar.schedule.weekdays);
  const slotTimes = [...calendar.schedule.slotTimes].sort();
  const blocked = new Set(calendar.schedule.blockedDates);
  const minStartMs = now.getTime() + Math.max(0, calendar.minLeadHours) * 3600_000;

  const maxDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  maxDay.setDate(maxDay.getDate() + Math.max(1, calendar.maxAdvanceDays));
  maxDay.setHours(23, 59, 59, 999);

  const countMap = new Map<string, number>();
  for (const b of bookings) {
    if (b.calendarId !== calendar.id) continue;
    const isConfirmed = b.status === 'confirmed';
    const isLivePending =
      b.status === 'pending' && Boolean(b.expiresAt && new Date(b.expiresAt).getTime() > now.getTime());
    if (!isConfirmed && !isLivePending) continue;
    const key = `${b.slotDate}|${b.slotTime}`;
    countMap.set(key, (countMap.get(key) ?? 0) + 1);
  }

  const start = new Date(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate());
  const end = new Date(toDate.getFullYear(), toDate.getMonth(), toDate.getDate());
  const slots: CalendarSlot[] = [];

  const cursor = new Date(start);
  let days = 0;
  while (cursor <= end && days <= 62) {
    days += 1;
    if (weekdays.has(cursor.getDay())) {
      const dateStr = formatDateISO(cursor);
      const isBlocked = blocked.has(dateStr);
      const isBeyond = cursor.getTime() > maxDay.getTime();

      for (const timeStr of slotTimes) {
        const slotStart = parseLocalSlotDate(dateStr, timeStr);
        const slotEnd = new Date(
          slotStart.getTime() + Math.max(15, calendar.slotDurationMinutes) * 60_000
        );
        const bookedCount = countMap.get(`${dateStr}|${timeStr}`) ?? 0;
        const maxTeams = Math.max(1, calendar.maxTeamsPerSlot);

        let reason: SlotUnavailableReason = 'ok';
        if (calendar.status === 'maintenance') {
          reason = 'maintenance';
        } else if (calendar.status === 'paused') {
          reason = 'paused';
        } else if (isBlocked) {
          reason = 'blocked';
        } else if (slotStart.getTime() <= now.getTime()) {
          reason = 'past';
        } else if (slotStart.getTime() < minStartMs) {
          reason = 'lead_time';
        } else if (isBeyond) {
          reason = 'beyond_horizon';
        } else if (bookedCount >= maxTeams) {
          reason = 'full';
        }

        slots.push({
          date: dateStr,
          time: timeStr,
          startAt: slotStart.toISOString(),
          endAt: slotEnd.toISOString(),
          bookedCount,
          maxTeams,
          available: reason === 'ok',
          reason,
        });
      }
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  return slots;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n');
}

function toIcsUtcStamp(date: Date): string {
  const iso = date.toISOString().replace(/[-:]/g, '');
  return `${iso.slice(0, 15)}Z`;
}

export function buildIcsContent(
  calendar: Pick<BookingCalendar, 'slug' | 'title' | 'gcCode' | 'description' | 'meetingPoint'>,
  booking: Pick<
    BookingRecord,
    'id' | 'slotStartAt' | 'slotEndAt' | 'playerName' | 'teamSize' | 'locale' | 'startCode' | 'manageToken'
  >,
  includeStartCode: boolean,
  origin = 'https://cachebuilder.de'
): string {
  const start = new Date(booking.slotStartAt);
  const end = new Date(booking.slotEndAt);
  const isEn = booking.locale === 'en';
  const prefix = calendar.gcCode ? `${calendar.gcCode} – ` : '';
  const summary = `${prefix}${calendar.title}`;

  const descParts: string[] = [
    isEn
      ? `Booking for: ${booking.playerName} (${booking.teamSize})`
      : `Buchung für: ${booking.playerName} (${booking.teamSize})`,
  ];
  if (includeStartCode && booking.startCode) {
    descParts.push(`${isEn ? 'Start code' : 'Startcode'}: ${booking.startCode}`);
  }
  if (calendar.description) {
    descParts.push('', calendar.description);
  }
  if (booking.manageToken) {
    const cleanOrigin = origin.replace(/\/$/, '');
    descParts.push(
      '',
      `${isEn ? 'Manage / Cancel' : 'Verwalten / Stornieren'}: ${cleanOrigin}/book/${calendar.slug}?cancel=${encodeURIComponent(booking.manageToken)}`
    );
  }

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//CacheBuilder//Cache Calendar//DE',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${booking.id}@cachebuilder.de`,
    `DTSTAMP:${toIcsUtcStamp(new Date())}`,
    `DTSTART:${toIcsUtcStamp(start)}`,
    `DTEND:${toIcsUtcStamp(end)}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`,
  ];
  if (calendar.meetingPoint) {
    lines.push(`LOCATION:${escapeIcsText(calendar.meetingPoint)}`);
  }
  lines.push('STATUS:CONFIRMED', 'END:VEVENT', 'END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

export function triggerIcsDownload(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildBadgeSvgDataUrl(
  calendar: Pick<BookingCalendar, 'gcCode' | 'title' | 'status'>,
  nextSlotLabel: string,
  locale: 'de' | 'en'
): string {
  const label = calendar.gcCode || calendar.title.slice(0, 18);
  let value = nextSlotLabel;
  let color = '#059669';
  if (calendar.status === 'maintenance') {
    value = locale === 'en' ? 'Maintenance' : 'Wartung';
    color = '#d97706';
  } else if (calendar.status === 'paused') {
    value = locale === 'en' ? 'Paused' : 'Pausiert';
    color = '#64748b';
  }
  const leftW = Math.max(72, Math.round(label.length * 7.2 + 20));
  const rightW = Math.max(92, Math.round(value.length * 6.8 + 20));
  const totalW = leftW + rightW;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="24" role="img">
<rect width="${leftW}" height="24" rx="5" fill="#1e293b"/>
<rect x="${leftW}" width="${rightW}" height="24" rx="5" fill="${color}"/>
<rect x="${leftW - 5}" width="10" height="24" fill="${color}"/>
<g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,sans-serif" font-size="11" font-weight="600">
<text x="${leftW / 2}" y="16">${escapeXml(label)}</text>
<text x="${leftW + rightW / 2}" y="16">${escapeXml(value)}</text>
</g></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function renderEmailTemplate(
  template: string,
  vars: Record<string, string | number | undefined>
): string {
  return template.replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, (match, key: string) => {
    const val = vars[key];
    return val === undefined ? match : String(val);
  });
}

function parseMinutes(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export function isOpenAccessWindowActive(
  openAccess: CalendarOpenAccess | undefined,
  now: Date = new Date()
): boolean {
  if (!openAccess?.enabled) return false;
  const dateStr = formatDateISO(now);
  if (openAccess.startDate && dateStr < openAccess.startDate) return false;
  if (openAccess.endDate && dateStr > openAccess.endDate) return false;
  if (openAccess.weekdays.length > 0 && !openAccess.weekdays.includes(now.getDay())) {
    return false;
  }

  const curMin = now.getHours() * 60 + now.getMinutes();
  const startMin = parseMinutes(openAccess.startTime);
  const endMin = parseMinutes(openAccess.endTime);
  if (startMin !== null && endMin !== null) {
    if (startMin <= endMin) {
      return curMin >= startMin && curMin <= endMin;
    }
    return curMin >= startMin || curMin <= endMin;
  }
  if (startMin !== null) return curMin >= startMin;
  if (endMin !== null) return curMin <= endMin;
  return true;
}

export function verifyLocalStageAccess(
  calendar: BookingCalendar,
  bookings: BookingRecord[],
  stage: CalendarStage,
  accessCode?: string | null,
  now: Date = new Date()
): { allowed: boolean; reason: StageLockReason | 'ok' } {
  if (!stage.requireAccessCode) {
    return { allowed: true, reason: 'ok' };
  }

  const code = (accessCode ?? '').trim();
  const openAccess = calendar.openAccess ?? createEmptyOpenAccess();
  const windowActive = isOpenAccessWindowActive(openAccess, now);
  const generalCode = openAccess.generalCode.trim();

  if (windowActive && !generalCode) {
    return { allowed: true, reason: 'ok' };
  }

  if (code && generalCode && code.toLowerCase() === generalCode.toLowerCase()) {
    return windowActive
      ? { allowed: true, reason: 'ok' }
      : { allowed: false, reason: 'outside_window' };
  }

  if (!code) {
    return {
      allowed: false,
      reason:
        openAccess.enabled && !generalCode && !windowActive
          ? 'outside_window'
          : 'access_code_required',
    };
  }

  const nowMs = now.getTime();
  const matchedBooking = bookings.some(
    (b) =>
      b.calendarId === calendar.id &&
      b.status === 'confirmed' &&
      Boolean(b.startCode) &&
      b.startCode!.trim().toUpperCase() === code.toUpperCase() &&
      new Date(b.slotStartAt).getTime() <= nowMs + 2 * 3600_000 &&
      new Date(b.slotEndAt).getTime() >= nowMs - 6 * 3600_000
  );

  if (matchedBooking) {
    return { allowed: true, reason: 'ok' };
  }

  return { allowed: false, reason: 'invalid_code' };
}

export function normalizeCalendar(raw: BookingCalendar): BookingCalendar {
  return {
    ...raw,
    bookingEnabled: raw.bookingEnabled ?? true,
    customTexts: { ...createEmptyCustomTexts(), ...(raw.customTexts ?? {}) },
    emailTemplates: {
      confirm: {
        subject: raw.emailTemplates?.confirm?.subject ?? '',
        body: raw.emailTemplates?.confirm?.body ?? '',
      },
      confirmed: {
        subject: raw.emailTemplates?.confirmed?.subject ?? '',
        body: raw.emailTemplates?.confirmed?.body ?? '',
      },
      reminder: {
        subject: raw.emailTemplates?.reminder?.subject ?? '',
        body: raw.emailTemplates?.reminder?.body ?? '',
      },
      startCode: {
        subject: raw.emailTemplates?.startCode?.subject ?? '',
        body: raw.emailTemplates?.startCode?.body ?? '',
      },
      cancel: {
        subject: raw.emailTemplates?.cancel?.subject ?? '',
        body: raw.emailTemplates?.cancel?.body ?? '',
      },
    },
    backgroundMediaId: raw.backgroundMediaId ?? null,
    backgroundMediaUrl: raw.backgroundMediaUrl ?? null,
    openAccess: { ...createEmptyOpenAccess(), ...(raw.openAccess ?? {}) },
  };
}

export async function printCalendarStageQrSheet(
  calendar: BookingCalendar,
  stages: CalendarStage[],
  origin: string,
  locale: 'de' | 'en'
): Promise<void> {
  if (stages.length === 0) return;
  const QRCode = (await import('qrcode')).default;
  const isEn = locale === 'en';
  const typeLabels: Record<CalendarStageType, string> = isEn
    ? { start: 'Start stage', waypoint: 'Waypoint', hint: 'Help station', final: 'Final stage' }
    : { start: 'Startstage', waypoint: 'Zwischenstation', hint: 'Hilfestation', final: 'Finalstage' };

  const cards = await Promise.all(
    stages.map(async (st) => {
      const url = `${origin.replace(/\/$/, '')}/book/${calendar.slug}/stage/${st.qrToken}`;
      const dataUrl = await QRCode.toDataURL(url, { width: 240, margin: 2 });
      return { st, url, dataUrl };
    })
  );

  const win = window.open('', '_blank', 'width=840,height=920');
  if (!win) return;
  const safeTitle = escapeXml(calendar.title);
  const safeGc = escapeXml(calendar.gcCode);
  const htmlCards = cards
    .map(
      ({ st, dataUrl }) => `
      <div class="card">
        <div class="meta">${safeGc ? `${safeGc} · ` : ''}${safeTitle}</div>
        <div class="badge">${escapeXml(typeLabels[st.stageType])}</div>
        <h3>${escapeXml(st.title)}</h3>
        <img src="${dataUrl}" alt="${escapeXml(st.title)}" />
        ${st.activationCode ? `<div class="code">${isEn ? 'Codeword' : 'Codewort'}: <strong>${escapeXml(st.activationCode)}</strong></div>` : ''}
      </div>`
    )
    .join('');

  win.document.write(`<!doctype html>
<html lang="${locale}"><head><meta charset="utf-8" /><title>QR Stages – ${safeTitle}</title>
<style>
  body { font-family: system-ui, sans-serif; padding: 20px; color: #0f172a; }
  h1 { font-size: 20px; margin: 0 0 16px; }
  .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px; }
  .card { border: 2px dashed #64748b; border-radius: 12px; padding: 14px; text-align: center; break-inside: avoid; }
  .meta { font-size: 10px; text-transform: uppercase; letter-spacing: 0.8px; color: #475569; }
  .badge { display: inline-block; margin-top: 6px; padding: 2px 8px; border-radius: 999px; font-size: 10px; font-weight: 700; background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; }
  .card h3 { margin: 6px 0; font-size: 15px; }
  img { width: 170px; height: 170px; display: block; margin: 8px auto; }
  .code { font-family: monospace; font-size: 12px; background: #f1f5f9; padding: 4px 8px; border-radius: 6px; display: inline-block; margin-top: 4px; }
</style></head>
<body>
  <h1>${isEn ? 'QR Code Sheet' : 'QR-Code-Druckbogen'}: ${safeTitle}</h1>
  <div class="grid">${htmlCards}</div>
  <script>window.onload = function() { window.print(); };</script>
</body></html>`);
  win.document.close();
}
