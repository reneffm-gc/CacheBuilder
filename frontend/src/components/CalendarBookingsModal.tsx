import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  Check,
  Copy,
  ExternalLink,
  Mail,
  Send,
  X,
  XCircle,
} from 'lucide-react';
import { isApiMode } from '../auth/authClient';
import {
  buildBadgeSvgDataUrl,
  type BookingCalendar,
  type BookingRecord,
} from '../engine/calendarUtils';
import { useI18n } from '../i18n/I18nContext';
import { calendarRepository } from '../storage/calendarRepository';

interface CalendarBookingsModalProps {
  calendar: BookingCalendar;
  onCalendarUpdated: (cal: BookingCalendar) => void;
  onClose: () => void;
}

export function CalendarBookingsModal({
  calendar,
  onCalendarUpdated,
  onClose,
}: CalendarBookingsModalProps) {
  const { locale, t } = useI18n();
  const [scope, setScope] = useState<'upcoming' | 'all'>('upcoming');
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedBadge, setCopiedBadge] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const [maintMessage, setMaintMessage] = useState('');
  const [setMaintStatus, setSetMaintStatus] = useState(true);
  const [cancelUpcoming, setCancelUpcoming] = useState(false);
  const [sendingMaint, setSendingMaint] = useState(false);
  const [maintFeedback, setMaintFeedback] = useState<string | null>(null);

  const publicUrl = `${window.location.origin}/book/${calendar.slug}`;
  const badgeUrl = calendarRepository.getBadgeUrl(calendar.slug, locale);
  const badgePreviewSrc = isApiMode()
    ? badgeUrl
    : buildBadgeSvgDataUrl(calendar, locale === 'en' ? 'Next: Preview' : 'Frei: Vorschau', locale);
  const badgeHtmlSnippet = `<a href="${publicUrl}" target="_blank" rel="noopener"><img src="${badgeUrl}" alt="${calendar.gcCode || calendar.title}" /></a>`;

  const loadBookings = async () => {
    setLoading(true);
    try {
      const list = await calendarRepository.listBookings(calendar.id, scope);
      setBookings(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadBookings();
  }, [calendar.id, scope]);

  const copyText = (text: string, kind: 'link' | 'badge') => {
    navigator.clipboard?.writeText(text);
    if (kind === 'link') {
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } else {
      setCopiedBadge(true);
      window.setTimeout(() => setCopiedBadge(false), 1800);
    }
  };

  const handleCancelBooking = async (booking: BookingRecord) => {
    const reason = window.prompt(t('cal.bookings.cancelReasonPrompt'), '');
    if (reason === null) return;
    setCancellingId(booking.id);
    try {
      await calendarRepository.ownerCancelBooking(calendar.id, booking.id, reason);
      await loadBookings();
    } finally {
      setCancellingId(null);
    }
  };

  const handleSendMaintenance = async () => {
    if (maintMessage.trim().length < 3) return;
    setSendingMaint(true);
    setMaintFeedback(null);
    try {
      const res = await calendarRepository.maintenanceNotify(calendar.id, {
        message: maintMessage.trim(),
        setMaintenanceStatus: setMaintStatus,
        cancelUpcoming,
      });
      onCalendarUpdated(res.calendar);
      setMaintFeedback(
        t('cal.maint.sentToast', {
          notified: res.notifiedCount,
          cancelled: res.cancelledCount,
        })
      );
      setMaintMessage('');
      await loadBookings();
    } catch (err) {
      setMaintFeedback(err instanceof Error ? err.message : t('cal.errSaveFailed'));
    } finally {
      setSendingMaint(false);
    }
  };

  const statusBadgeClass: Record<BookingRecord['status'], string> = {
    confirmed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    pending: 'bg-amber-50 text-amber-700 border-amber-200',
    cancelled: 'bg-red-50 text-red-700 border-red-200',
    expired: 'bg-slate-100 text-slate-500 border-slate-200',
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <CalendarDays className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-base font-bold text-slate-900">{calendar.title}</h2>
              <p className="text-xs text-slate-500">
                {calendar.gcCode ? `${calendar.gcCode} · ` : ''}
                {t('cal.bookings.modalSubtitle')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Share link & GC Listing SVG badge */}
          <section className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                readOnly
                value={publicUrl}
                className="flex-1 min-w-[200px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono text-slate-700"
              />
              <button
                type="button"
                onClick={() => copyText(publicUrl, 'link')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedLink ? t('cal.copied') : t('cal.copyLink')}
              </button>
              <a
                href={publicUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                {t('cal.openPage')}
              </a>
            </div>

            <div className="border-t border-slate-200 pt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {t('cal.badge.title')}
                </div>
                <img src={badgePreviewSrc} alt={calendar.title} className="h-6" />
              </div>
              <button
                type="button"
                onClick={() => copyText(badgeHtmlSnippet, 'badge')}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                {copiedBadge ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedBadge ? t('cal.copied') : t('cal.badge.copyHtml')}
              </button>
            </div>
          </section>

          {/* Bookings list */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">{t('cal.bookings.title')}</h3>
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setScope('upcoming')}
                  className={`rounded-md px-2.5 py-1 ${
                    scope === 'upcoming' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {t('cal.bookings.upcoming')}
                </button>
                <button
                  type="button"
                  onClick={() => setScope('all')}
                  className={`rounded-md px-2.5 py-1 ${
                    scope === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {t('cal.bookings.all')}
                </button>
              </div>
            </div>

            {loading ? (
              <div className="py-6 text-center text-xs text-slate-500">{t('common.loading')}</div>
            ) : bookings.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
                {t('cal.bookings.empty')}
              </div>
            ) : (
              <div className="space-y-2">
                {bookings.map((b) => (
                  <div
                    key={b.id}
                    className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-900">
                          {b.slotDate} · {b.slotTime}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${statusBadgeClass[b.status]}`}
                        >
                          {t(`cal.bookingStatus.${b.status}`)}
                        </span>
                        {b.startCode && (
                          <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-800">
                            {b.startCode}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-700">
                        <strong>{b.playerName}</strong> · {b.teamSize}{' '}
                        {t('cal.bookings.persons')}
                        {b.playerEmail && <span className="text-slate-500"> · {b.playerEmail}</span>}
                      </div>
                      {b.note && (
                        <div className="text-[11px] text-slate-500 italic">„{b.note}“</div>
                      )}
                      <div className="flex flex-wrap gap-2 text-[10px] text-slate-400">
                        {b.reminderSentAt && (
                          <span className="inline-flex items-center gap-1">
                            <Mail className="h-3 w-3" /> {t('cal.bookings.reminderSent')}
                          </span>
                        )}
                        {b.startCodeSentAt && (
                          <span className="inline-flex items-center gap-1">
                            <Check className="h-3 w-3" /> {t('cal.bookings.codeSent')}
                          </span>
                        )}
                        {b.anonymizedAt && <span>{t('cal.bookings.anonymized')}</span>}
                      </div>
                    </div>

                    {(b.status === 'confirmed' || b.status === 'pending') && (
                      <button
                        type="button"
                        disabled={cancellingId === b.id}
                        onClick={() => void handleCancelBooking(b)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        {t('cal.bookings.cancelBtn')}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Maintenance broadcast (Stufe 2) */}
          <section className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-3">
            <div className="flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">{t('cal.maint.title')}</h3>
                <p className="text-xs text-slate-600">{t('cal.maint.subtitle')}</p>
              </div>
            </div>

            <textarea
              rows={2}
              value={maintMessage}
              onChange={(e) => setMaintMessage(e.target.value)}
              placeholder={t('cal.maint.placeholder')}
              className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs"
            />

            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={setMaintStatus}
                  onChange={(e) => setSetMaintStatus(e.target.checked)}
                  className="accent-amber-600"
                />
                {t('cal.maint.setStatus')}
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cancelUpcoming}
                  onChange={(e) => setCancelUpcoming(e.target.checked)}
                  className="accent-red-600"
                />
                {t('cal.maint.cancelAll')}
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              {maintFeedback ? (
                <span className="text-xs font-medium text-emerald-800">{maintFeedback}</span>
              ) : (
                <span />
              )}
              <button
                type="button"
                disabled={sendingMaint || maintMessage.trim().length < 3}
                onClick={() => void handleSendMaintenance()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {sendingMaint ? t('common.loading') : t('cal.maint.sendBtn')}
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
