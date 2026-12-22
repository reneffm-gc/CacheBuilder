import { useMemo, useState } from 'react';
import { Check, Copy, FileText, Printer, X } from 'lucide-react';
import { buildReviewerHtml, buildReviewerPlainText } from '../engine/reviewerDoc';
import type { GameDefinition } from '../engine/schema';
import { useI18n } from '../i18n/I18nContext';

interface ReviewerDocModalProps {
  game: GameDefinition;
  onClose: () => void;
}

export function ReviewerDocModal({ game, onClose }: ReviewerDocModalProps) {
  const { locale, t } = useI18n();
  const [copied, setCopied] = useState(false);

  const plainText = useMemo(() => buildReviewerPlainText(game, locale), [game, locale]);

  const handleCopyPlain = async () => {
    try {
      await navigator.clipboard.writeText(plainText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback nicht nötig, Textarea ist direkt markierbar
    }
  };

  const handleOpenPrint = () => {
    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) return;
    win.document.write(buildReviewerHtml(game, locale));
    win.document.close();
  };

  return (
    <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-5">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <FileText className="h-5 w-5 text-emerald-600 shrink-0" />
              {t('reviewer.title')}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">{t('reviewer.subtitle')}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={() => void handleCopyPlain()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors"
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? t('reviewer.copiedBtn') : t('reviewer.copyPlainBtn')}
          </button>
          <button
            type="button"
            onClick={handleOpenPrint}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <Printer className="h-4 w-4" />
            {t('reviewer.printPdfBtn')}
          </button>
        </div>

        <div className="flex-1 overflow-hidden p-5 flex flex-col gap-2">
          <label className="text-xs font-bold uppercase tracking-wide text-slate-500">
            {t('reviewer.plainLabel')}
          </label>
          <textarea
            readOnly
            value={plainText}
            onFocus={(e) => e.currentTarget.select()}
            className="flex-1 min-h-[320px] w-full resize-none rounded-xl border border-slate-200 bg-slate-50 p-3.5 font-mono text-xs leading-relaxed text-slate-800"
          />
        </div>
      </div>
    </div>
  );
}
