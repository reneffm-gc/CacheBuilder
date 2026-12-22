import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Download,
  KeyRound,
  MapPin,
  Users,
  XCircle,
} from 'lucide-react';
import { isApiMode, type PowSolution } from '../auth/authClient';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { PowCaptcha } from '../components/PowCaptcha';
import { ThemeToggle } from '../components/ThemeToggle';
import {
  buildIcsContent,
  formatDateISO,
  triggerIcsDownload,
  type CalendarSlot,
  type PlayerBookingView,
  type PublicCalendarView,
} from '../engine/calendarUtils';
import { usePageSeo } from '../hooks/usePageSeo';
import { useI18n } from '../i18n/I18nContext';
import { calendarRepository } from '../storage/calendarRepository';

export function BookingPage() {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { locale, t } = useI18n();
  const isEn = locale === 'en';
  const apiMode = isApiMode();

  const [view, setView] = useState<PublicCalendarView | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedSlot, setSelectedSlot] = useState<CalendarSlot | null>(null);
  const [monthOffset, setMonthOffset] = useState(0);

  const [playerName, setPlayerName] = useState('');
  const [playerEmail, setPlayerEmail] = useState('');
  const [teamSize, setTeamSize] = useState(2);
  const [note, setNote] = useState('');
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const [captcha, setCaptcha] = useState<PowSolution | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeBooking, setActiveBooking] = useState<PlayerBookingView | null>(null);
  const [pendingConfirmHint, setPendingConfirmHint] = useState(false);
  const [confirmMode, setConfirmMode] = useState(false);

  const cal = view?.calendar ?? null;

  usePageSeo({
    title: cal ? `${cal.title} – ${t('cal.page.seoSuffix')}` : t('cal.page.seoSuffix'),
    description: cal?.description || t('seo.homeDescription'),
    canonicalPath: slug ? `/book/${slug}` : '/book',
    robots: 'noindex, follow',
  });

  const loadCalendar = async () => {
    if (!slug) return;
    setLoading(true);
    try {
      const data = await calendarRepository.getPublicCalendar(slug);
      setView(data);
      if (data && !selectedDate) {
        const firstAvailable = data.slots.find((s) => s.available);
        if (firstAvailable) setSelectedDate(firstAvailable.date);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCalendar();
  }, [slug]);

  // Handle ?confirm=<token> and ?cancel=<manageToken>
  useEffect(() => {
    if (!slug) return;
    const confirmToken = searchParams.get('confirm');
    const cancelToken = searchParams.get('cancel');

    if (confirmToken) {
      setConfirmMode(true);
      setErrorMsg(null);
      calendarRepository
        .confirmBooking(slug, confirmToken)
        .then((booking) => {
          setActiveBooking(booking);
          setPendingConfirmHint(false);
          setSearchParams({}, { replace: true });
          void loadCalendar();
        })
        .catch((err) => {
          setErrorMsg(err instanceof Error ? err.message : t('cal.page.confirmError'));
        });
    } else if (cancelToken) {
      setConfirmMode(true);
      setErrorMsg(null);
      calendarRepository
        .getManagedBooking(slug, cancelToken)
        .then((booking) => {
          if (booking) {
            setActiveBooking(booking);
          } else {
            setErrorMsg(t('cal.page.notFoundBooking'));
          }
        })
        .catch((err) => {
          setErrorMsg(err instanceof Error ? err.message : t('cal.page.notFoundBooking'));
        });
    }
  }, [slug]);

  const slotsByDate = useMemo(() => {
    const map = new Map<string, CalendarSlot[]>();
    for (const slot of view?.slots ?? []) {
      const arr = map.get(slot.date) ?? [];
      arr.push(slot);
      map.set(slot.date, arr);
    }
    return map;
  }, [view]);

  const monthMeta = useMemo(() => {
    const now = new Date();
    const first = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
    const year = first.getFullYear();
    const month = first.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const startWeekday = (first.getDay() + 6) % 7; // Mon = 0
    const title = first.toLocaleDateString(isEn ? 'en-US' : 'de-DE', {
      month: 'long',
      year: 'numeric',
    });
    const cells: Array<string | null> = Array.from({ length: startWeekday }, () => null);
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push(formatDateISO(new Date(year, month, d)));
    }
    return { title, cells };
  }, [monthOffset, isEn]);

  const daySlots = selectedDate ? slotsByDate.get(selectedDate) ?? [] : [];
  const weekdayHeaders = isEn
    ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
    : ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!slug || !selectedSlot) return;
    if (apiMode && !captcha) {
      setErrorMsg(t('captcha.required'));
      return;
    }
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await calendarRepository.createBooking(slug, {
        slotDate: selectedSlot.date,
        slotTime: selectedSlot.time,
        playerName: playerName.trim(),
        playerEmail: playerEmail.trim(),
        teamSize,
        note: note.trim(),
        locale,
        privacyAccepted,
        captcha: apiMode ? captcha : undefined,
        website: honeypot,
      });
      setActiveBooking(res.booking);
      setPendingConfirmHint(res.requiresEmailConfirm);
      setConfirmMode(false);
      setSelectedSlot(null);
      setCaptchaReset((c) => c + 1);
      await loadCalendar();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('cal.page.bookError'));
      setCaptchaReset((c) => c + 1);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSelfCancel = async () => {
    if (!slug || !activeBooking?.manageToken) return;
    if (!window.confirm(t('cal.page.cancelConfirm'))) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const cancelled = await calendarRepository.cancelManagedBooking(
        slug,
        activeBooking.manageToken
      );
      setActiveBooking(cancelled);
      await loadCalendar();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('cal.page.cancelError'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadIcs = () => {
    if (!cal || !activeBooking) return;
    const apiUrl = calendarRepository.getIcsUrl(cal.slug, activeBooking.manageToken);
    if (apiUrl) {
      window.open(apiUrl, '_blank', 'noopener');
      return;
    }
    const content = buildIcsContent(
      cal,
      {
        id: activeBooking.id,
        slotStartAt: activeBooking.slotStartAt,
        slotEndAt: activeBooking.slotEndAt,
        playerName: activeBooking.playerName,
        teamSize: activeBooking.teamSize,
        locale,
        startCode: activeBooking.startCode,
        manageToken: activeBooking.manageToken,
      },
      Boolean(activeBooking.startCode),
      window.location.origin
    );
    triggerIcsDownload(`${cal.slug}-${activeBooking.slotDate}.ics`, content);
  };

  const handleDemoConfirm = async () => {
    if (!slug || !activeBooking?.confirmToken) return;
    setSubmitting(true);
    try {
      const confirmed = await calendarRepository.confirmBooking(slug, activeBooking.confirmToken);
      setActiveBooking(confirmed);
      setPendingConfirmHint(false);
      await loadCalendar();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="min-h-full flex flex-col bg-slate-50 text-slate-900 relative"
      style={
        cal?.backgroundMediaUrl
          ? {
              backgroundImage: `url(${cal.backgroundMediaUrl})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              backgroundAttachment: 'fixed',
            }
          : undefined
      }
    >
      {cal?.backgroundMediaUrl && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 bg-slate-950/55 backdrop-blur-[2px]"
        />
      )}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur relative">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-3">
          <Link to={isEn ? '/en' : '/'} className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
              <Compass className="h-5 w-5" />
            </span>
            <div className="leading-tight">
              <span className="block text-base font-bold tracking-tight text-slate-900">
                CacheBuilder
              </span>
              <span className="hidden sm:block text-[11px] text-slate-500">
                {t('cal.page.headerSub')}
              </span>
            </div>
          </Link>
          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:py-8 space-y-6">
        {loading && !cal ? (
          <div className="py-16 text-center text-sm text-slate-500">{t('common.loading')}</div>
        ) : !cal ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center space-y-2">
            <h1 className="text-lg font-bold text-slate-900">{t('cal.page.notFoundTitle')}</h1>
            <p className="text-sm text-slate-500">{t('cal.page.notFoundText')}</p>
          </div>
        ) : (
          <>
            {/* Calendar header card */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  {cal.gcCode && (
                    <span className="inline-block rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-700">
                      {cal.gcCode}
                    </span>
                  )}
                  <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
                    {cal.title}
                  </h1>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${
                    cal.status === 'active'
                      ? 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                      : cal.status === 'maintenance'
                      ? 'border border-amber-200 bg-amber-50 text-amber-700'
                      : 'border border-slate-200 bg-slate-100 text-slate-600'
                  }`}
                >
                  {t(`cal.status.${cal.status}`)}
                </span>
              </div>

              {cal.customTexts.intro && (
                <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 px-4 py-3 text-sm text-emerald-950 whitespace-pre-line">
                  {cal.customTexts.intro}
                </div>
              )}

              {cal.description && (
                <p className="text-sm text-slate-600 whitespace-pre-line">{cal.description}</p>
              )}

              {cal.customTexts.rules && (
                <div className="rounded-xl bg-amber-50/70 border border-amber-200 px-4 py-3 text-xs text-amber-950 whitespace-pre-line">
                  <strong className="block mb-1">{t('cal.texts.rulesLabel')}</strong>
                  {cal.customTexts.rules}
                </div>
              )}

              {cal.openAccess.enabled && (
                <div
                  className={`rounded-xl border px-4 py-3 text-xs space-y-1 ${
                    cal.openAccess.activeNow
                      ? 'border-blue-200 bg-blue-50 text-blue-950'
                      : 'border-slate-200 bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className="font-bold">
                    {cal.openAccess.activeNow
                      ? t('cal.openAccess.bannerActive')
                      : t('cal.openAccess.bannerScheduled')}
                  </div>
                  <div>
                    {cal.openAccess.startTime}–{cal.openAccess.endTime}
                    {cal.openAccess.startDate || cal.openAccess.endDate
                      ? ` · ${cal.openAccess.startDate || '…'} – ${cal.openAccess.endDate || '…'}`
                      : ''}
                    {cal.openAccess.requiresCode ? ` · ${t('cal.openAccess.codeNeeded')}` : ''}
                  </div>
                  {cal.openAccess.note && <div className="opacity-90">{cal.openAccess.note}</div>}
                </div>
              )}

              <div className="flex flex-wrap gap-3 text-xs text-slate-600 pt-1">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1">
                  <Clock className="h-3.5 w-3.5 text-emerald-600" />
                  {cal.slotDurationMinutes} min
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1">
                  <Users className="h-3.5 w-3.5 text-emerald-600" />
                  max. {cal.maxPersonsPerTeam} {t('cal.bookings.persons')}
                </span>
                {cal.meetingPoint && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1">
                    <MapPin className="h-3.5 w-3.5 text-emerald-600" />
                    {cal.meetingPoint}
                  </span>
                )}
                {cal.hasStartCode && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1 text-emerald-800 font-medium">
                    <KeyRound className="h-3.5 w-3.5" />
                    {t('cal.page.includesStartCode')}
                  </span>
                )}
              </div>

              {cal.status !== 'active' && (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
                  <div>
                    <strong>
                      {cal.status === 'maintenance'
                        ? t('cal.page.maintenanceTitle')
                        : t('cal.page.pausedTitle')}
                    </strong>
                    {cal.maintenanceNote && <p className="mt-0.5">{cal.maintenanceNote}</p>}
                  </div>
                </div>
              )}

              {(cal.linkedGameSlug || cal.hasStages) && (
                <div className="pt-1 flex flex-wrap gap-2">
                  {cal.hasStages && (
                    <Link
                      to={`/book/${cal.slug}/stages`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      {t('cal.page.openStagePortal')}
                    </Link>
                  )}
                  {cal.linkedGameSlug && (
                    <Link
                      to={`/play/${cal.linkedGameSlug}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                    >
                      <Compass className="h-3.5 w-3.5" />
                      {t('cal.page.openLinkedGame')}
                    </Link>
                  )}
                </div>
              )}
            </section>

            {errorMsg && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                {errorMsg}
              </div>
            )}

            {/* Confirmation / status / manage view */}
            {activeBooking && (
              <section
                className={`rounded-2xl border p-5 sm:p-6 shadow-sm space-y-4 ${
                  activeBooking.status === 'cancelled'
                    ? 'border-red-200 bg-red-50/70'
                    : activeBooking.status === 'pending'
                    ? 'border-amber-200 bg-amber-50/70'
                    : 'border-emerald-200 bg-emerald-50/70'
                }`}
              >
                <div className="flex items-start gap-3">
                  {activeBooking.status === 'cancelled' ? (
                    <XCircle className="h-6 w-6 shrink-0 text-red-600" />
                  ) : activeBooking.status === 'pending' ? (
                    <Clock className="h-6 w-6 shrink-0 text-amber-600" />
                  ) : (
                    <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600" />
                  )}
                  <div className="space-y-1">
                    <h2 className="text-base font-bold text-slate-900">
                      {activeBooking.status === 'cancelled'
                        ? t('cal.page.cancelledTitle')
                        : activeBooking.status === 'pending'
                        ? t('cal.page.pendingTitle')
                        : t('cal.page.confirmedTitle')}
                    </h2>
                    <p className="text-xs text-slate-700">
                      {pendingConfirmHint && activeBooking.status === 'pending'
                        ? t('cal.page.pendingText', { minutes: cal.pendingExpireMinutes })
                        : activeBooking.status === 'confirmed'
                        ? cal.customTexts.confirmation || t('cal.page.confirmedText')
                        : ''}
                    </p>
                  </div>
                </div>

                <div className="grid gap-2 sm:grid-cols-2 rounded-xl bg-white border border-slate-200 p-4 text-xs">
                  <div>
                    <span className="text-slate-500">{t('cal.page.slotLabel')}: </span>
                    <strong className="font-mono">
                      {activeBooking.slotDate} · {activeBooking.slotTime}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">{t('cal.page.teamLabel')}: </span>
                    <strong>
                      {activeBooking.playerName} ({activeBooking.teamSize})
                    </strong>
                  </div>
                  {activeBooking.startCode && (
                    <div className="sm:col-span-2 flex items-center gap-2 pt-1">
                      <span className="text-slate-500">{t('cal.page.startCodeLabel')}:</span>
                      <code className="rounded-lg bg-slate-900 px-3 py-1 font-mono text-sm font-bold tracking-wider text-emerald-300">
                        {activeBooking.startCode}
                      </code>
                    </div>
                  )}
                  {activeBooking.startCodePending && (
                    <div className="sm:col-span-2 text-amber-800 pt-1">
                      {t('cal.page.startCodeDelayed', {
                        hours: activeBooking.startCodeHoursBefore,
                      })}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {activeBooking.status === 'pending' && !apiMode && activeBooking.confirmToken && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleDemoConfirm()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {t('cal.page.demoConfirmBtn')}
                    </button>
                  )}
                  {activeBooking.status === 'confirmed' && (
                    <button
                      type="button"
                      onClick={handleDownloadIcs}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <Download className="h-4 w-4" />
                      {t('cal.page.downloadIcs')}
                    </button>
                  )}
                  {(activeBooking.status === 'confirmed' || activeBooking.status === 'pending') && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleSelfCancel()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                    >
                      <XCircle className="h-4 w-4" />
                      {t('cal.page.cancelBtn')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveBooking(null);
                      setConfirmMode(false);
                      setSearchParams({}, { replace: true });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Calendar className="h-4 w-4" />
                    {t('cal.page.bookAnother')}
                  </button>
                </div>
              </section>
            )}

            {/* Calendar grid + slot picker + booking form */}
            {!cal.bookingEnabled ? (
              <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm space-y-3">
                <h2 className="text-base font-bold text-slate-900">
                  {t('cal.page.noBookingRequiredTitle')}
                </h2>
                <p className="mx-auto max-w-md text-xs text-slate-600">
                  {t('cal.page.noBookingRequiredText')}
                </p>
                {cal.hasStages && (
                  <Link
                    to={`/book/${cal.slug}/stages`}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
                  >
                    <KeyRound className="h-4 w-4" />
                    {t('cal.page.openStagePortal')}
                  </Link>
                )}
              </section>
            ) : !confirmMode && (!activeBooking || activeBooking.status === 'cancelled') && (
              <div className="grid gap-6 lg:grid-cols-5">
                <section className="lg:col-span-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                      <CalendarDays className="h-4 w-4 text-emerald-600" />
                      {monthMeta.title}
                    </h2>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={monthOffset <= 0}
                        onClick={() => setMonthOffset((m) => Math.max(0, m - 1))}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={monthOffset >= 3}
                        onClick={() => setMonthOffset((m) => Math.min(3, m + 1))}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-slate-500">
                    {weekdayHeaders.map((w) => (
                      <div key={w} className="py-1">
                        {w}
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-7 gap-1">
                    {monthMeta.cells.map((dateStr, idx) => {
                      if (!dateStr) return <div key={`e-${idx}`} />;
                      const dayList = slotsByDate.get(dateStr) ?? [];
                      const hasFree = dayList.some((s) => s.available);
                      const hasAny = dayList.length > 0;
                      const isSelected = selectedDate === dateStr;
                      const dayNum = Number(dateStr.slice(8, 10));

                      return (
                        <button
                          key={dateStr}
                          type="button"
                          disabled={!hasAny}
                          onClick={() => {
                            setSelectedDate(dateStr);
                            setSelectedSlot(null);
                          }}
                          className={`h-10 rounded-lg text-xs font-semibold transition-colors ${
                            isSelected
                              ? 'bg-slate-900 text-white shadow-sm'
                              : hasFree
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                              : hasAny
                              ? 'bg-slate-100 text-slate-400'
                              : 'text-slate-300 cursor-default'
                          }`}
                        >
                          {dayNum}
                        </button>
                      );
                    })}
                  </div>

                  {selectedDate && (
                    <div className="border-t border-slate-100 pt-4 space-y-2.5">
                      <div className="text-xs font-bold text-slate-700">
                        {t('cal.page.slotsForDate', { date: selectedDate })}
                      </div>
                      {daySlots.length === 0 ? (
                        <p className="text-xs text-slate-500">{t('cal.page.noSlots')}</p>
                      ) : (
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                          {daySlots.map((slot) => {
                            const active =
                              selectedSlot?.date === slot.date && selectedSlot?.time === slot.time;
                            const freeCount = Math.max(0, slot.maxTeams - slot.bookedCount);
                            return (
                              <button
                                key={`${slot.date}-${slot.time}`}
                                type="button"
                                disabled={!slot.available}
                                onClick={() => setSelectedSlot(slot)}
                                className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                                  active
                                    ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
                                    : slot.available
                                    ? 'border-emerald-200 bg-emerald-50/60 text-slate-900 hover:bg-emerald-100'
                                    : 'border-slate-200 bg-slate-50 text-slate-400 line-through cursor-not-allowed'
                                }`}
                              >
                                <div className="font-mono text-sm font-bold">{slot.time}</div>
                                <div className={`text-[10px] ${active ? 'text-emerald-100' : 'text-slate-500'}`}>
                                  {slot.available
                                    ? slot.maxTeams > 1
                                      ? t('cal.page.spotsLeft', { count: freeCount })
                                      : t('cal.page.slotFree')
                                    : t(`cal.slotReason.${slot.reason}`)}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </section>

                {/* Booking form */}
                <section className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h2 className="text-sm font-bold text-slate-900 mb-3">
                    {t('cal.page.formTitle')}
                  </h2>

                  {!selectedSlot ? (
                    <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
                      {t('cal.page.pickSlotFirst')}
                    </p>
                  ) : (
                    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
                      <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-900 font-semibold">
                        {selectedSlot.date} · {selectedSlot.time} ({cal.slotDurationMinutes} min)
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          {t('cal.page.nameLabel')}
                        </label>
                        <input
                          type="text"
                          required
                          minLength={2}
                          maxLength={120}
                          value={playerName}
                          onChange={(e) => setPlayerName(e.target.value)}
                          placeholder="GC-Nickname"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          {t('cal.page.emailLabel')}
                        </label>
                        <input
                          type="email"
                          required
                          maxLength={190}
                          value={playerEmail}
                          onChange={(e) => setPlayerEmail(e.target.value)}
                          placeholder="team@example.de"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          {t('cal.page.teamSizeLabel')}
                        </label>
                        <input
                          type="number"
                          required
                          min={1}
                          max={cal.maxPersonsPerTeam}
                          value={teamSize}
                          onChange={(e) =>
                            setTeamSize(
                              Math.max(1, Math.min(cal.maxPersonsPerTeam, Number(e.target.value) || 1))
                            )
                          }
                          className="w-28 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          {t('cal.page.noteLabel')}
                        </label>
                        <textarea
                          rows={2}
                          maxLength={500}
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                        />
                      </div>

                      <label className="flex items-start gap-2 text-[11px] text-slate-600 cursor-pointer">
                        <input
                          type="checkbox"
                          required
                          checked={privacyAccepted}
                          onChange={(e) => setPrivacyAccepted(e.target.checked)}
                          className="mt-0.5 accent-emerald-600"
                        />
                        <span>
                          {t('cal.page.privacyPrefix', { days: cal.retentionDays })}{' '}
                          <Link
                            to={isEn ? '/privacy' : '/datenschutz'}
                            target="_blank"
                            className="text-emerald-700 underline"
                          >
                            {t('landing.privacy')}
                          </Link>
                        </span>
                      </label>

                      {apiMode && (
                        <PowCaptcha
                          resetCounter={captchaReset}
                          honeypot={honeypot}
                          onHoneypotChange={setHoneypot}
                          onSolved={setCaptcha}
                        />
                      )}

                      <button
                        type="submit"
                        disabled={submitting || (apiMode && !captcha)}
                        className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
                      >
                        {submitting
                          ? t('common.loading')
                          : cal.requireEmailConfirm
                          ? t('cal.page.reserveBtn')
                          : t('cal.page.bookBtn')}
                      </button>
                    </form>
                  )}
                </section>
              </div>
            )}
          </>
        )}
      </main>

      <footer className="relative z-10 mt-auto border-t border-slate-200 bg-slate-50/95 py-5 text-center text-xs text-slate-500">
        {cal?.customTexts.footer && (
          <div className="mb-1.5 text-slate-600 font-medium">{cal.customTexts.footer}</div>
        )}
        {t('landing.footer')} ·{' '}
        <Link to={isEn ? '/legal-notice' : '/impressum'} className="hover:underline">
          {t('landing.imprint')}
        </Link>{' '}
        |{' '}
        <Link to={isEn ? '/privacy' : '/datenschutz'} className="hover:underline">
          {t('landing.privacy')}
        </Link>
      </footer>
    </div>
  );
}
