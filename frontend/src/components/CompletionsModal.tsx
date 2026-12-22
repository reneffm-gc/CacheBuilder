import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  RefreshCw,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import type { GameDefinition } from '../engine/schema';
import { useI18n } from '../i18n/I18nContext';
import {
  gameRepository,
  type CompletionVerification,
  type GameCompletionsResponse,
} from '../storage/repository';

interface CompletionsModalProps {
  game: GameDefinition;
  onClose: () => void;
}

function formatDuration(seconds: number | null, locale: 'de' | 'en'): string {
  if (seconds === null || seconds < 0) return '—';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins === 0) {
    return locale === 'en' ? `${secs} s` : `${secs} Sek.`;
  }
  if (mins >= 60) {
    const hours = Math.floor(mins / 60);
    const remMins = mins % 60;
    return locale === 'en' ? `${hours} h ${remMins} min` : `${hours} Std. ${remMins} Min.`;
  }
  return locale === 'en' ? `${mins} min ${secs} s` : `${mins} Min. ${secs} Sek.`;
}

export function CompletionsModal({ game, onClose }: CompletionsModalProps) {
  const { locale, t } = useI18n();
  const codesEnabled = game.meta.completionCodeEnabled !== false;

  const [data, setData] = useState<GameCompletionsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [queryCode, setQueryCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verification, setVerification] = useState<CompletionVerification | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const loadCompletions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await gameRepository.getGameCompletions(game.id);
      setData(res);
    } catch {
      setError(t('completions.loadError'));
    } finally {
      setLoading(false);
    }
  }, [game.id, t]);

  useEffect(() => {
    void loadCompletions();
  }, [loadCompletions]);

  const handleVerify = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = queryCode.trim().toUpperCase();
    if (!cleaned) {
      setVerification(null);
      return;
    }
    setVerifying(true);
    setError(null);
    try {
      const res = await gameRepository.getGameCompletions(game.id, cleaned);
      setData(res);
      setVerification(res.verification);
    } catch {
      setError(t('completions.loadError'));
    } finally {
      setVerifying(false);
    }
  };

  const handleCopy = async (id: number, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
    } catch {
      // Clipboard nicht verfügbar
    }
  };

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleString(locale === 'en' ? 'en-US' : 'de-DE', {
      dateStyle: 'short',
      timeStyle: 'short',
    });

  return (
    <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl border border-slate-200">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-5">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <KeyRound className="h-5 w-5 text-emerald-600 shrink-0" />
              <h2 className="text-lg font-bold text-slate-900 truncate">
                {t('completions.title')}
              </h2>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  codesEnabled
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                {codesEnabled ? t('completions.codesActive') : t('completions.codesDisabled')}
              </span>
            </div>
            <p className="text-xs text-slate-500 truncate">
              {game.meta.title} ·{' '}
              <span className="font-mono font-semibold">
                {data?.stats.startsCount ?? game.stats?.startsCount ?? 0} {t('dashboard.startsLabel')} ·{' '}
                {data?.stats.completionsCount ?? game.stats?.completionsCount ?? 0}{' '}
                {t('dashboard.completionsLabel')}
              </span>
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => void loadCompletions()}
              disabled={loading}
              title={t('completions.refresh')}
              aria-label={t('completions.refresh')}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('common.close')}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Code prüfen */}
          <form onSubmit={(e) => void handleVerify(e)} className="space-y-2.5">
            <label className="block text-xs font-bold uppercase tracking-wide text-slate-600">
              {t('completions.verifyTitle')}
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={queryCode}
                  onChange={(e) => {
                    setQueryCode(e.target.value.toUpperCase());
                    if (verification) setVerification(null);
                  }}
                  placeholder={t('completions.verifyPlaceholder')}
                  className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-8 py-2 text-sm font-mono uppercase tracking-wider text-slate-900 focus:border-emerald-500 focus:outline-none"
                />
                {queryCode && (
                  <button
                    type="button"
                    onClick={() => {
                      setQueryCode('');
                      setVerification(null);
                    }}
                    aria-label={t('common.close')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={verifying || !queryCode.trim()}
                className="shrink-0 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {t('completions.verifyButton')}
              </button>
            </div>

            {verification && (
              <div
                className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs ${
                  verification.valid
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-red-200 bg-red-50 text-red-900'
                }`}
              >
                {verification.valid ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                )}
                <div className="space-y-0.5">
                  <div className="font-bold">
                    {verification.valid
                      ? t('completions.validTitle')
                      : t('completions.invalidTitle')}
                  </div>
                  <div>
                    {verification.valid && verification.match
                      ? t('completions.validDetails', {
                          code: verification.code,
                          date: formatDate(verification.match.completedAt),
                          duration: formatDuration(verification.match.durationSeconds, locale),
                        })
                      : t('completions.invalidText', { code: verification.code })}
                  </div>
                </div>
              </div>
            )}
          </form>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              {error}
            </div>
          )}

          {/* Liste der letzten Abschlüsse */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
              {t('completions.listTitle')}
            </h3>

            {loading && !data ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                {t('common.loading')}
              </div>
            ) : !data || data.completions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-500">
                {t('completions.empty')}
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-3 py-2 font-semibold">{t('completions.colCode')}</th>
                      <th className="px-3 py-2 font-semibold">{t('completions.colDate')}</th>
                      <th className="px-3 py-2 font-semibold text-right">
                        {t('completions.colDuration')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.completions.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2">
                          {item.completionCode ? (
                            <span className="inline-flex items-center gap-1.5 font-mono font-bold text-slate-900">
                              <span className="rounded bg-slate-100 px-1.5 py-0.5">
                                {item.completionCode}
                              </span>
                              <button
                                type="button"
                                onClick={() => void handleCopy(item.id, item.completionCode!)}
                                title={t('common.copy')}
                                className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                              >
                                {copiedId === item.id ? (
                                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </span>
                          ) : (
                            <span className="text-slate-400 italic">{t('completions.noCode')}</span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-slate-600 whitespace-nowrap">
                          {formatDate(item.completedAt)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-slate-700 whitespace-nowrap">
                          {formatDuration(item.durationSeconds, locale)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
