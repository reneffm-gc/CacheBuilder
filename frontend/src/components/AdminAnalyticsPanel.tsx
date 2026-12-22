import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Laptop,
  Monitor,
  RefreshCw,
  Smartphone,
  Tablet,
} from 'lucide-react';
import {
  ApiError,
  authClient,
  isAnalyticsIgnored,
  setAnalyticsIgnored,
  type AdminAnalyticsSummary,
  type AnalyticsBreakdownItem,
} from '../auth/authClient';
import { useI18n } from '../i18n/I18nContext';

interface AdminAnalyticsPanelProps {
  onToast?: (msg: string) => void;
}

const PERIOD_OPTIONS = [7, 14, 30, 90] as const;

export function AdminAnalyticsPanel({ onToast }: AdminAnalyticsPanelProps) {
  const { locale, t } = useI18n();
  const [days, setDays] = useState<(typeof PERIOD_OPTIONS)[number]>(30);
  const [data, setData] = useState<AdminAnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ignoredSelf, setIgnoredSelf] = useState<boolean>(() => isAnalyticsIgnored());

  const handleToggleIgnoreSelf = () => {
    const next = !ignoredSelf;
    setAnalyticsIgnored(next);
    setIgnoredSelf(isAnalyticsIgnored());
    onToast?.(next ? t('admin.analytics.ignoreEnabledToast') : t('admin.analytics.ignoreDisabledToast'));
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authClient.getAdminAnalytics(days);
      setData(res);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : t('admin.analytics.loadError');
      setError(msg);
      onToast?.(msg);
    } finally {
      setLoading(false);
    }
  }, [days, t, onToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const regionNames = useMemo(() => {
    try {
      return new Intl.DisplayNames([locale === 'en' ? 'en' : 'de'], { type: 'region' });
    } catch {
      return null;
    }
  }, [locale]);

  const formatCountry = (code: string) => {
    if (!code || code === 'UNKNOWN') return t('admin.analytics.unknown');
    try {
      const name = regionNames?.of(code.toUpperCase());
      return name ? `${name} (${code.toUpperCase()})` : code.toUpperCase();
    } catch {
      return code.toUpperCase();
    }
  };

  const formatDeviceLabel = (device: string) => {
    if (device === 'mobile') return t('admin.analytics.deviceMobile');
    if (device === 'tablet') return t('admin.analytics.deviceTablet');
    if (device === 'desktop') return t('admin.analytics.deviceDesktop');
    return device;
  };

  const formatReferrer = (val: string) =>
    !val || val === 'DIRECT' ? t('admin.analytics.directVisit') : val;

  const formatShortDate = (isoDate: string) => {
    const [year, month, day] = isoDate.split('-').map(Number);
    if (!year || !month || !day) return isoDate;
    return `${String(day).padStart(2, '0')}.${String(month).padStart(2, '0')}.`;
  };

  const maxDailyPageviews = useMemo(() => {
    if (!data || data.daily.length === 0) return 1;
    return Math.max(1, ...data.daily.map((d) => d.pageviews));
  }, [data]);

  const totalDeviceVisitors = useMemo(() => {
    if (!data) return 0;
    return data.breakdowns.devices.reduce((acc, item) => acc + item.visitors, 0);
  }, [data]);

  const renderBreakdownCard = (
    title: string,
    icon: React.ReactNode,
    items: AnalyticsBreakdownItem[],
    formatLabel: (val: string) => string,
    mono = false
  ) => {
    const maxVal = items.length > 0 ? Math.max(1, ...items.map((i) => i.visitors || i.pageviews)) : 1;
    return (
      <div className="rounded-xl border border-amber-200 bg-white p-3.5 space-y-2.5">
        <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
          {icon}
          {title}
        </h4>
        {items.length === 0 ? (
          <p className="text-xs text-slate-400 italic">{t('admin.analytics.noData')}</p>
        ) : (
          <ul className="space-y-2">
            {items.map((item) => {
              const barPct = Math.round(((item.visitors || item.pageviews) / maxVal) * 100);
              return (
                <li key={item.value} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span
                      className={`truncate font-medium text-slate-800 ${mono ? 'font-mono text-[11px]' : ''}`}
                      title={item.value}
                    >
                      {formatLabel(item.value)}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-slate-600">
                      <strong>{item.visitors}</strong> / {item.pageviews}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all"
                      style={{ width: `${Math.max(4, barPct)}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  };

  return (
    <div className="mt-4 border-t border-amber-200 pt-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-amber-700" />
          <h3 className="text-sm font-bold text-slate-900">{t('admin.analytics.title')}</h3>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {PERIOD_OPTIONS.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setDays(opt)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                days === opt
                  ? 'bg-emerald-600 text-white'
                  : 'border border-amber-200 bg-white text-slate-700 hover:bg-amber-100'
              }`}
            >
              {opt}d
            </button>
          ))}
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            title={t('admin.analytics.refresh')}
            aria-label={t('admin.analytics.refresh')}
            className="rounded-lg border border-amber-200 bg-white p-1.5 text-slate-600 hover:bg-amber-100 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Eigenes Gerät per Opt-out-Cookie ausschließen */}
      <div
        className={`flex flex-col gap-2 rounded-xl border px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between ${
          ignoredSelf
            ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
            : 'border-amber-200 bg-white text-slate-700'
        }`}
      >
        <div className="flex items-center gap-2 text-xs font-medium">
          {ignoredSelf ? (
            <EyeOff className="h-4 w-4 shrink-0 text-emerald-600" />
          ) : (
            <Eye className="h-4 w-4 shrink-0 text-slate-500" />
          )}
          <span>
            {ignoredSelf ? t('admin.analytics.ignoreActive') : t('admin.analytics.ignoreInactive')}
          </span>
        </div>
        <button
          type="button"
          onClick={handleToggleIgnoreSelf}
          className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
            ignoredSelf
              ? 'border border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-100'
              : 'bg-slate-900 text-white hover:bg-slate-800'
          }`}
        >
          {ignoredSelf
            ? t('admin.analytics.ignoreDisableBtn')
            : t('admin.analytics.ignoreEnableBtn')}
        </button>
      </div>

      {loading && !data ? (
        <div className="rounded-xl border border-amber-200 bg-white p-6 text-center text-xs text-slate-500">
          {t('common.loading')}
        </div>
      ) : data ? (
        <>
          {/* 4 KPI-Karten */}
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: t('admin.analytics.today'), c: data.overview.today },
              { label: t('admin.analytics.last7Days'), c: data.overview.last7Days },
              { label: t('admin.analytics.last30Days'), c: data.overview.last30Days },
              { label: t('admin.analytics.total'), c: data.overview.total },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-xl border border-amber-200 bg-white p-3.5 space-y-1"
              >
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  {kpi.label}
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold text-slate-900 font-mono">
                    {kpi.c.visitors.toLocaleString(locale === 'en' ? 'en-US' : 'de-DE')}
                  </span>
                  <span className="text-[11px] font-medium text-slate-500">
                    {t('admin.analytics.visitors')}
                  </span>
                </div>
                <div className="text-xs text-emerald-700 font-medium">
                  {kpi.c.pageviews.toLocaleString(locale === 'en' ? 'en-US' : 'de-DE')}{' '}
                  {t('admin.analytics.pageviews')}
                </div>
              </div>
            ))}
          </div>

          {/* Plattform-Summen */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-xl border border-amber-200 bg-white px-3.5 py-2.5 text-xs text-slate-600">
            <span>
              <strong className="font-mono text-slate-900">{data.platform.usersCount}</strong>{' '}
              {t('admin.analytics.platformUsers')}
            </span>
            <span>
              <strong className="font-mono text-slate-900">{data.platform.gamesCount}</strong>{' '}
              {t('admin.analytics.platformGames')} ({data.platform.publishedGamesCount}{' '}
              {t('common.live')})
            </span>
            <span>
              <strong className="font-mono text-slate-900">{data.platform.totalPlayStarts}</strong>{' '}
              {t('dashboard.startsLabel')}
            </span>
            <span>
              <strong className="font-mono text-slate-900">
                {data.platform.totalPlayCompletions}
              </strong>{' '}
              {t('dashboard.completionsLabel')}
            </span>
          </div>

          {/* Balkendiagramm Verlauf */}
          <div className="rounded-xl border border-amber-200 bg-white p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-600">
                {t('admin.analytics.dailyTitle', { days: data.daily.length })}
              </h4>
              <span className="flex items-center gap-3 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" />
                  {t('admin.analytics.pageviews')}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-xs bg-sky-500" />
                  {t('admin.analytics.visitors')}
                </span>
              </span>
            </div>
            <div className="flex h-36 items-end gap-1 pt-2">
              {data.daily.map((point) => {
                const pvHeight = Math.round((point.pageviews / maxDailyPageviews) * 100);
                const visHeight = Math.round((point.visitors / maxDailyPageviews) * 100);
                return (
                  <div
                    key={point.date}
                    title={`${formatShortDate(point.date)} — ${point.visitors} ${t('admin.analytics.visitors')}, ${point.pageviews} ${t('admin.analytics.pageviews')}`}
                    className="group flex h-full flex-1 flex-col items-center justify-end gap-1 min-w-0"
                  >
                    <div className="relative flex h-full w-full items-end justify-center gap-px">
                      <div
                        className="w-1/2 rounded-t-xs bg-emerald-500/85 group-hover:bg-emerald-600 transition-all"
                        style={{ height: point.pageviews > 0 ? `${Math.max(4, pvHeight)}%` : '2px', opacity: point.pageviews > 0 ? 1 : 0.25 }}
                      />
                      <div
                        className="w-1/2 rounded-t-xs bg-sky-500/85 group-hover:bg-sky-600 transition-all"
                        style={{ height: point.visitors > 0 ? `${Math.max(4, visHeight)}%` : '2px', opacity: point.visitors > 0 ? 1 : 0.25 }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex justify-between text-[10px] font-mono text-slate-400">
              <span>{data.daily[0] ? formatShortDate(data.daily[0].date) : ''}</span>
              <span>
                {data.daily[data.daily.length - 1]
                  ? formatShortDate(data.daily[data.daily.length - 1].date)
                  : ''}
              </span>
            </div>
          </div>

          {/* Gerätetypen (PC / Smartphone / Tablet) */}
          <div className="rounded-xl border border-amber-200 bg-white p-3.5 space-y-2.5">
            <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
              <Laptop className="h-3.5 w-3.5 text-emerald-600" />
              {t('admin.analytics.devicesTitle')}
            </h4>
            {data.breakdowns.devices.length === 0 ? (
              <p className="text-xs text-slate-400 italic">{t('admin.analytics.noData')}</p>
            ) : (
              <div className="grid gap-2.5 sm:grid-cols-3">
                {data.breakdowns.devices.map((dev) => {
                  const pct =
                    totalDeviceVisitors > 0
                      ? Math.round((dev.visitors / totalDeviceVisitors) * 100)
                      : 0;
                  const Icon =
                    dev.value === 'mobile'
                      ? Smartphone
                      : dev.value === 'tablet'
                        ? Tablet
                        : Monitor;
                  return (
                    <div
                      key={dev.value}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-800">
                        <span className="inline-flex items-center gap-1.5">
                          <Icon className="h-4 w-4 text-emerald-600" />
                          {formatDeviceLabel(dev.value)}
                        </span>
                        <span className="font-mono text-emerald-700">{pct}%</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                        <div
                          className="h-full rounded-full bg-emerald-500"
                          style={{ width: `${Math.max(dev.visitors > 0 ? 4 : 0, pct)}%` }}
                        />
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {dev.visitors} {t('admin.analytics.visitors')} · {dev.pageviews}{' '}
                        {t('admin.analytics.pageviews')}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Detail-Aufschlüsselungen: Herkunft & Seiten oben, Länder/Browser/OS darunter */}
          <div className="grid gap-3 md:grid-cols-2">
            {renderBreakdownCard(
              t('admin.analytics.referrersTitle'),
              <ExternalLink className="h-3.5 w-3.5 text-indigo-600" />,
              data.breakdowns.referrers ?? [],
              formatReferrer
            )}
            {renderBreakdownCard(
              t('admin.analytics.topPagesTitle'),
              <Monitor className="h-3.5 w-3.5 text-amber-600" />,
              data.breakdowns.topPages,
              (v) => v,
              true
            )}
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {renderBreakdownCard(
              t('admin.analytics.countriesTitle'),
              <Globe className="h-3.5 w-3.5 text-emerald-600" />,
              data.breakdowns.countries,
              formatCountry
            )}
            {renderBreakdownCard(
              t('admin.analytics.browsersTitle'),
              <BarChart3 className="h-3.5 w-3.5 text-sky-600" />,
              data.breakdowns.browsers,
              (v) => v
            )}
            {renderBreakdownCard(
              t('admin.analytics.osTitle'),
              <Laptop className="h-3.5 w-3.5 text-violet-600" />,
              data.breakdowns.operatingSystems,
              (v) => v
            )}
          </div>

          <p className="text-[11px] text-slate-500 leading-relaxed">
            {t('admin.analytics.privacyNote')}
          </p>
        </>
      ) : null}
    </div>
  );
}
