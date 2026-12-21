import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Printer } from 'lucide-react';
import type { QrCodeDef } from '../engine/schema';
import { useI18n } from '../i18n/I18nContext';

interface QrCodeDisplayProps {
  qr: QrCodeDef;
  gameTitle?: string;
}

export function QrCodeDisplay({ qr, gameTitle }: QrCodeDisplayProps) {
  const { locale, t } = useI18n();
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(qr.code || ' ', {
      width: 280,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [qr.code]);

  const handleDownload = () => {
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `qr-${qr.code.toLowerCase().replace(/[^a-z0-9-_]/g, '_')}.png`;
    link.click();
  };

  const handlePrint = () => {
    if (!dataUrl) return;
    const win = window.open('', '_blank', 'width=520,height=640');
    if (!win) return;
    const safeTitle = escapeHtml(gameTitle || 'CacheBuilder');
    const safeLabel = escapeHtml(qr.label);
    const safeCode = escapeHtml(qr.code);
    const safeDesc = escapeHtml(qr.description);
    win.document.write(`<!doctype html>
<html lang="${locale}">
<head>
  <meta charset="utf-8" />
  <title>QR-Code: ${safeLabel}</title>
  <style>
    body { font-family: system-ui, sans-serif; text-align: center; padding: 32px; color: #0f172a; }
    .card { border: 2px dashed #64748b; border-radius: 16px; padding: 28px; display: inline-block; max-width: 360px; }
    img { width: 240px; height: 240px; display: block; margin: 16px auto; }
    .code { font-family: monospace; font-size: 20px; font-weight: 700; letter-spacing: 2px; background: #f1f5f9; padding: 6px 14px; border-radius: 8px; display: inline-block; }
    .game { font-size: 12px; color: #475569; text-transform: uppercase; letter-spacing: 1px; }
    p { font-size: 14px; color: #334155; }
  </style>
</head>
<body>
  <div class="card">
    <div class="game">${safeTitle}</div>
    <h2>${safeLabel}</h2>
    <img src="${dataUrl}" alt="${safeLabel}" />
    <div class="code">${safeCode}</div>
    ${safeDesc ? `<p>${safeDesc}</p>` : ''}
  </div>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`);
    win.document.close();
  };

  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
      {dataUrl ? (
        <img
          src={dataUrl}
          alt={`QR-Code ${qr.label}`}
          className="h-44 w-44 rounded-lg border border-slate-100"
        />
      ) : (
        <div className="flex h-44 w-44 items-center justify-center rounded-lg bg-slate-100 text-xs text-slate-500">
          {t('qr.generating')}
        </div>
      )}
      <div className="text-center">
        <div className="font-mono text-sm font-bold tracking-wider text-slate-800 bg-slate-100 px-3 py-1 rounded-md">
          {qr.code || '—'}
        </div>
      </div>
      <div className="flex gap-2 w-full">
        <button
          type="button"
          onClick={handleDownload}
          disabled={!dataUrl}
          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <Download className="h-3.5 w-3.5" /> {t('common.png')}
        </button>
        <button
          type="button"
          onClick={handlePrint}
          disabled={!dataUrl}
          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          <Printer className="h-3.5 w-3.5" /> {t('common.print')}
        </button>
      </div>
    </div>
  );
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
