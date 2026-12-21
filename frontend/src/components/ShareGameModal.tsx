import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, Globe, X } from 'lucide-react';
import type { GameDefinition } from '../engine/schema';
import { useI18n } from '../i18n/I18nContext';

interface ShareGameModalProps {
  game: GameDefinition;
  onPublish: () => void;
  onClose: () => void;
}

export function ShareGameModal({ game, onPublish, onClose }: ShareGameModalProps) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const [qrUrl, setQrUrl] = useState('');

  const playUrl = `${window.location.origin}/play/${game.slug || game.id}`;
  const isPublished = (game.status ?? 'draft') === 'published';

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(playUrl, {
      width: 260,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {
        if (active) setQrUrl('');
      });
    return () => {
      active = false;
    };
  }, [playUrl]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(playUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard nicht verfügbar
    }
  };

  const handleDownloadQr = () => {
    if (!qrUrl) return;
    const link = document.createElement('a');
    link.href = qrUrl;
    link.download = `start-qr-${game.slug || game.id}.png`;
    link.click();
  };

  return (
    <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{t('share.title')}</h2>
            <p className="text-xs text-slate-500">{t('share.subtitle')}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {!isPublished && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 space-y-2">
            <p>{t('share.draftNotice')}</p>
            <button
              type="button"
              onClick={onPublish}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700"
            >
              <Globe className="h-3.5 w-3.5" /> {t('share.publishNow')}
            </button>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            {t('share.linkLabel')}
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              readOnly
              value={playUrl}
              className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-mono text-slate-800"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 shrink-0"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5" /> {t('common.copied')}
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" /> {t('common.copy')}
                </>
              )}
            </button>
          </div>
        </div>

        <div className="flex flex-col items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
          {qrUrl ? (
            <img
              src={qrUrl}
              alt={t('share.qrAlt')}
              className="h-44 w-44 rounded-lg border border-slate-200 bg-white"
            />
          ) : (
            <div className="flex h-44 w-44 items-center justify-center text-xs text-slate-500">
              {t('share.qrGenerating')}
            </div>
          )}
          <button
            type="button"
            disabled={!qrUrl}
            onClick={handleDownloadQr}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" /> {t('share.downloadQr')}
          </button>
        </div>
      </div>
    </div>
  );
}
