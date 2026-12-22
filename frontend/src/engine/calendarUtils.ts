import type { PowSolution } from '../auth/authClient';
import { slugifyTitle } from './schema';

export type CalendarStatus = 'active' | 'maintenance' | 'paused';
export type StartCodeMode = 'none' | 'fixed' | 'per_booking';
export type StartCodeDelivery = 'immediate' | 'before_slot';
export type BookingStatus = 'pending' | 'confirmed' | 'cancelled' | 'expired';
export type SlotUnavailableReason =
  | 'ok'
  | 'full'
  | 'blocked'
  | 'past'
  | 'lead_time'
  | 'beyond_horizon'
  | 'paused'
  | 'maintenance';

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
  maintenanceNote: string;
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
  maintenanceNote: string;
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
    maintenanceNote: '',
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
