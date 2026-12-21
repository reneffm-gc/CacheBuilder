import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { authClient, type PowSolution } from '../auth/authClient';
import { solvePowChallenge } from '../auth/powSolver';
import { useI18n } from '../i18n/I18nContext';

interface PowCaptchaProps {
  resetCounter: number;
  honeypot: string;
  onHoneypotChange: (val: string) => void;
  onSolved: (solution: PowSolution | null) => void;
}

export function PowCaptcha({
  resetCounter,
  honeypot,
  onHoneypotChange,
  onSolved,
}: PowCaptchaProps) {
  const { t } = useI18n();
  const [status, setStatus] = useState<'idle' | 'solving' | 'verified' | 'error'>('idle');
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    abortRef.current?.abort();
    setStatus('idle');
    onSolved(null);
    return () => {
      abortRef.current?.abort();
    };
  }, [resetCounter]);

  const handleVerify = async () => {
    if (status === 'solving' || status === 'verified') return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setStatus('solving');
    onSolved(null);
    try {
      const challenge = await authClient.getCaptchaChallenge();
      const solution = await solvePowChallenge(challenge, controller.signal);
      if (controller.signal.aborted) return;
      setStatus('verified');
      onSolved(solution);
    } catch {
      if (controller.signal.aborted) return;
      setStatus('error');
      onSolved(null);
    }
  };

  return (
    <div className="space-y-1">
      {/* Unsichtbares Honeypot-Feld gegen einfache Bots */}
      <div aria-hidden="true" className="hidden">
        <label htmlFor="cb-website-field">Website</label>
        <input
          id="cb-website-field"
          type="text"
          name="website"
          tabIndex={-1}
          autoComplete="off"
          value={honeypot}
          onChange={(e) => onHoneypotChange(e.target.value)}
        />
      </div>

      <button
        type="button"
        onClick={() => void handleVerify()}
        disabled={status === 'solving'}
        className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
          status === 'verified'
            ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
            : status === 'error'
            ? 'border-red-300 bg-red-50 text-red-800 hover:bg-red-100'
            : 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
        }`}
      >
        <span className="flex items-center gap-2.5">
          {status === 'solving' ? (
            <Loader2 className="h-5 w-5 animate-spin text-emerald-600 shrink-0" />
          ) : status === 'verified' ? (
            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
          ) : (
            <span className="h-5 w-5 rounded border-2 border-slate-400 bg-white shrink-0" />
          )}
          <span className="text-xs font-semibold">
            {status === 'solving'
              ? t('captcha.solving')
              : status === 'verified'
              ? t('captcha.verified')
              : status === 'error'
              ? t('captcha.retry')
              : t('captcha.label')}
          </span>
        </span>
        <span className="inline-flex items-center gap-1 text-[10px] text-slate-500 shrink-0">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
          {t('captcha.badge')}
        </span>
      </button>
    </div>
  );
}
