import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Compass,
  KeyRound,
  Lock,
  Search,
  Volume2,
} from 'lucide-react';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { ThemeToggle } from '../components/ThemeToggle';
import type {
  CalendarStageType,
  PublicCalendarInfo,
  PublicStageView,
} from '../engine/calendarUtils';
import { usePageSeo } from '../hooks/usePageSeo';
import { useI18n } from '../i18n/I18nContext';
import { calendarRepository } from '../storage/calendarRepository';

function getStoredCode(slug: string): string {
  try {
    return sessionStorage.getItem(`cb:stage-code:${slug}`) ?? '';
  } catch {
    return '';
  }
}

function setStoredCode(slug: string, code: string): void {
  try {
    if (code.trim()) {
      sessionStorage.setItem(`cb:stage-code:${slug}`, code.trim());
    } else {
      sessionStorage.removeItem(`cb:stage-code:${slug}`);
    }
  } catch {
    // ignore
  }
}

export function CalendarStagePage() {
  const { slug, token } = useParams<{ slug: string; token?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { locale, t } = useI18n();
  const isEn = locale === 'en';

  const [calendar, setCalendar] = useState<PublicCalendarInfo | null>(null);
  const [stage, setStage] = useState<PublicStageView | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [accessCode, setAccessCode] = useState<string>(() => {
    const fromQuery = searchParams.get('code');
    if (fromQuery) return fromQuery;
    return slug ? getStoredCode(slug) : '';
  });
  const [stageCodeInput, setStageCodeInput] = useState('');
  const [showSpoiler, setShowSpoiler] = useState(false);

  const activeBg = stage?.backgroundMediaUrl ?? calendar?.backgroundMediaUrl ?? null;

  usePageSeo({
    title: stage
      ? `${stage.title} – CacheBuilder`
      : calendar
      ? `${calendar.title} – ${t('cal.stagePage.portalSeo')}`
      : t('cal.stagePage.portalSeo'),
    description: calendar?.description || t('seo.homeDescription'),
    canonicalPath: token ? `/book/${slug}/stage/${token}` : `/book/${slug}/stages`,
    robots: 'noindex, nofollow',
  });

  const loadData = async (overrideAccessCode?: string) => {
    if (!slug) return;
    setLoading(true);
    setErrorMsg(null);
    setShowSpoiler(false);
    const codeToUse = overrideAccessCode !== undefined ? overrideAccessCode : accessCode;
    try {
      if (token) {
        const res = await calendarRepository.getPublicStage(slug, token, codeToUse);
        if (!res) {
          setStage(null);
          setErrorMsg(t('cal.stagePage.notFound'));
        } else {
          setStage(res);
          setCalendar(res.calendar);
        }
      } else {
        setStage(null);
        const calView = await calendarRepository.getPublicCalendar(slug);
        setCalendar(calView?.calendar ?? null);
        if (!calView) {
          setErrorMsg(t('cal.page.notFoundTitle'));
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('cal.stagePage.notFound'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [slug, token]);

  const handleUnlock = async (e: FormEvent) => {
    e.preventDefault();
    if (!slug) return;
    setStoredCode(slug, accessCode);
    await loadData(accessCode);
  };

  const handleLookup = async (e: FormEvent) => {
    e.preventDefault();
    if (!slug || !stageCodeInput.trim()) return;
    setStoredCode(slug, accessCode);
    setLoading(true);
    setErrorMsg(null);
    setShowSpoiler(false);
    try {
      const found = await calendarRepository.lookupStageByCode(
        slug,
        stageCodeInput.trim(),
        accessCode
      );
      setStage(found);
      setCalendar(found.calendar);
      setStageCodeInput('');
      navigate(`/book/${slug}/stage/${found.qrToken}`, { replace: true });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('cal.stagePage.codeNotFound'));
    } finally {
      setLoading(false);
    }
  };

  const typeBadgeStyle: Record<CalendarStageType, string> = {
    start: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    waypoint: 'bg-blue-100 text-blue-800 border-blue-200',
    hint: 'bg-amber-100 text-amber-800 border-amber-200',
    final: 'bg-purple-100 text-purple-800 border-purple-200',
  };

  return (
    <div
      className="min-h-full flex flex-col bg-slate-50 text-slate-900 relative"
      style={
        activeBg
          ? {
              backgroundImage: `url(${activeBg})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              backgroundAttachment: 'fixed',
            }
          : undefined
      }
    >
      {activeBg && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"
        />
      )}

      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur relative">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3">
          <Link to={slug ? `/book/${slug}` : isEn ? '/en' : '/'} className="flex items-center gap-2 min-w-0">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
              <Compass className="h-4 w-4" />
            </span>
            <span className="truncate text-sm font-bold text-slate-900">
              {calendar?.title || 'CacheBuilder'}
            </span>
          </Link>
          <div className="flex items-center gap-2 shrink-0">
            <LanguageSwitcher />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-2xl flex-1 px-4 py-6 sm:py-8 space-y-5">
        {slug && calendar?.bookingEnabled && (
          <Link
            to={`/book/${slug}`}
            className={`inline-flex items-center gap-1.5 text-xs font-semibold hover:underline ${
              activeBg ? 'text-white drop-shadow' : 'text-emerald-700'
            }`}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t('cal.stagePage.backToCalendar')}
          </Link>
        )}

        {errorMsg && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 shadow-sm">
            {errorMsg}
          </div>
        )}

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white/95 p-10 text-center text-sm text-slate-500 shadow-lg">
            {t('common.loading')}
          </div>
        ) : stage ? (
          <article className="rounded-2xl border border-slate-200 bg-white/95 p-5 sm:p-7 shadow-xl space-y-5 backdrop-blur">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${typeBadgeStyle[stage.stageType]}`}
                >
                  {t(`cal.stageType.${stage.stageType}`)}
                </span>
                {calendar?.gcCode && (
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-600">
                    {calendar.gcCode}
                  </span>
                )}
              </div>
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
                {stage.title}
              </h1>
            </div>

            {stage.locked ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 space-y-3">
                <div className="flex items-start gap-2.5">
                  <Lock className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
                  <div className="space-y-1">
                    <h2 className="text-sm font-bold text-amber-950">
                      {t('cal.stagePage.lockedTitle')}
                    </h2>
                    <p className="text-xs text-amber-900">
                      {stage.lockReason === 'outside_window'
                        ? t('cal.stagePage.lockOutsideWindow')
                        : stage.lockReason === 'invalid_code'
                        ? t('cal.stagePage.lockInvalidCode')
                        : t('cal.stagePage.lockNeedCode')}
                    </p>
                  </div>
                </div>

                {calendar?.openAccess.enabled && (
                  <div className="rounded-lg bg-white/80 border border-amber-200 px-3 py-2 text-[11px] text-slate-700">
                    <strong>{t('cal.stagePage.openHours')}:</strong> {calendar.openAccess.startTime}–
                    {calendar.openAccess.endTime}
                    {calendar.openAccess.startDate || calendar.openAccess.endDate
                      ? ` (${calendar.openAccess.startDate || '…'} – ${calendar.openAccess.endDate || '…'})`
                      : ''}
                  </div>
                )}

                <form onSubmit={(e) => void handleUnlock(e)} className="flex flex-wrap gap-2 pt-1">
                  <input
                    type="text"
                    value={accessCode}
                    onChange={(e) => setAccessCode(e.target.value)}
                    placeholder={t('cal.stagePage.accessCodePlaceholder')}
                    className="flex-1 min-w-[180px] rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm font-mono"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                  >
                    {t('cal.stagePage.unlockBtn')}
                  </button>
                </form>

                {slug && calendar?.bookingEnabled && (
                  <div className="pt-1">
                    <Link
                      to={`/book/${slug}`}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 hover:underline"
                    >
                      <CalendarDays className="h-3.5 w-3.5" />
                      {t('cal.stagePage.bookSlotLink')}
                    </Link>
                  </div>
                )}
              </div>
            ) : (
              <>
                {stage.audioMediaUrl && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-emerald-900">
                      <Volume2 className="h-4 w-4 text-emerald-600" />
                      {t('cal.stagePage.audioHeading')}
                    </div>
                    <audio controls preload="metadata" src={stage.audioMediaUrl} className="w-full" />
                  </div>
                )}

                {stage.body && (
                  <div className="text-sm sm:text-base leading-relaxed text-slate-800 whitespace-pre-line">
                    {stage.body}
                  </div>
                )}

                {stage.spoilerText && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setShowSpoiler((v) => !v)}
                      className="w-full flex items-center justify-between px-4 py-3 text-left text-xs font-bold text-amber-900 hover:bg-amber-100/60"
                    >
                      <span>{t('cal.stagePage.spoilerToggle')}</span>
                      {showSpoiler ? (
                        <ChevronDown className="h-4 w-4" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )}
                    </button>
                    {showSpoiler && (
                      <div className="border-t border-amber-200 px-4 py-3 text-sm text-amber-950 whitespace-pre-line">
                        {stage.spoilerText}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </article>
        ) : null}

        {/* Codeword / station number entry */}
        {calendar && (
          <section className="rounded-2xl border border-slate-200 bg-white/95 p-5 shadow-lg space-y-3 backdrop-blur">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <KeyRound className="h-4 w-4 text-emerald-600" />
              {stage ? t('cal.stagePage.nextCodeTitle') : t('cal.stagePage.portalHeading')}
            </h2>
            <p className="text-xs text-slate-600">{t('cal.stagePage.portalText')}</p>

            {calendar.openAccess.enabled && (
              <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900">
                <strong>
                  {calendar.openAccess.activeNow
                    ? t('cal.openAccess.bannerActive')
                    : t('cal.openAccess.bannerScheduled')}
                </strong>{' '}
                ({calendar.openAccess.startTime}–{calendar.openAccess.endTime})
              </div>
            )}

            <form onSubmit={(e) => void handleLookup(e)} className="space-y-2.5">
              <input
                type="text"
                required
                value={stageCodeInput}
                onChange={(e) => setStageCodeInput(e.target.value)}
                placeholder={t('cal.stagePage.stageCodePlaceholder')}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono"
              />
              <input
                type="text"
                value={accessCode}
                onChange={(e) => setAccessCode(e.target.value)}
                placeholder={t('cal.stagePage.accessCodeOptionalPlaceholder')}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-mono"
              />
              <button
                type="submit"
                disabled={loading || !stageCodeInput.trim()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <Search className="h-4 w-4" />
                {t('cal.stagePage.openStageBtn')}
              </button>
            </form>
          </section>
        )}
      </main>

      <footer className="relative z-10 mt-auto border-t border-slate-200 bg-slate-50/95 py-4 text-center text-xs text-slate-500">
        {calendar?.customTexts.footer && (
          <div className="mb-1 text-slate-600 font-medium">{calendar.customTexts.footer}</div>
        )}
        {t('landing.footer')}
      </footer>
    </div>
  );
}
