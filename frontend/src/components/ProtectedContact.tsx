import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Mail } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { useTheme } from '../theme/ThemeContext';

const XOR_KEY = 0x5a;

// XOR-kodierte UTF-8-Byte-Arrays: verhindert Klartext-Erkennung im HTML/DOM und JS-Bundle
const DATA_NAME = [8, 63, 52, 153, 243, 122, 24, 40, 63, 46, 32];
const DATA_STREET = [29, 53, 63, 46, 50, 63, 41, 46, 40, 59, 153, 197, 63, 122, 107, 105, 106];
const DATA_CITY = [108, 105, 104, 104, 111, 122, 22, 59, 52, 61, 63, 52];
const DATA_COUNTRY_DE = [30, 31, 15, 14, 9, 25, 18, 22, 27, 20, 30];
const DATA_COUNTRY_EN = [29, 31, 8, 23, 27, 20, 3];
const DATA_EMAIL = [55, 59, 51, 54, 26, 40, 63, 52, 63, 56, 40, 63, 46, 32, 116, 62, 63];

function decodeBytes(encoded: number[]): string {
  const bytes = new Uint8Array(encoded.map((b) => b ^ XOR_KEY));
  return new TextDecoder('utf-8').decode(bytes);
}

interface ProtectedContactProps {
  mode: 'full' | 'emailOnly';
}

export function ProtectedContact({ mode }: ProtectedContactProps) {
  const { locale } = useI18n();
  const { isDark } = useTheme();
  const isEn = locale === 'en';
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.max(1, window.devicePixelRatio || 1);

    if (mode === 'emailOnly') {
      const text = decodeBytes(DATA_EMAIL);
      const font = '600 14px ui-sans-serif, system-ui, -apple-system, sans-serif';
      ctx.font = font;
      const width = Math.ceil(ctx.measureText(text).width) + 8;
      const height = 22;

      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);
      ctx.font = font;
      ctx.fillStyle = isDark ? '#34d399' : '#047857';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 2, height / 2 + 1);
      return;
    }

    const lines = [
      decodeBytes(DATA_NAME),
      decodeBytes(DATA_STREET),
      decodeBytes(DATA_CITY),
      decodeBytes(isEn ? DATA_COUNTRY_EN : DATA_COUNTRY_DE),
      '',
      `${isEn ? 'Email' : 'E-Mail'}: ${decodeBytes(DATA_EMAIL)}`,
    ];

    const width = 320;
    const lineHeight = 24;
    const padY = 14;
    const padX = 16;
    const height = lines.length * lineHeight + padY * 2;

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);
    ctx.textBaseline = 'top';

    lines.forEach((line, idx) => {
      if (!line) return;
      ctx.font =
        idx === 0
          ? '700 16px ui-sans-serif, system-ui, -apple-system, sans-serif'
          : '500 14px ui-sans-serif, system-ui, -apple-system, sans-serif';
      ctx.fillStyle =
        idx === 0
          ? isDark
            ? '#f8fafc'
            : '#0f172a'
          : idx === 5
            ? isDark
              ? '#34d399'
              : '#047857'
            : isDark
              ? '#cbd5e1'
              : '#334155';
      ctx.fillText(line, padX, padY + idx * lineHeight);
    });
  }, [mode, isEn, isDark]);

  const handleOpenMail = () => {
    const scheme = ['mai', 'lto', ':'].join('');
    window.location.href = `${scheme}${decodeBytes(DATA_EMAIL)}`;
  };

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(decodeBytes(DATA_EMAIL));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard nicht verfügbar
    }
  };

  if (mode === 'emailOnly') {
    return (
      <span className="inline-flex flex-wrap items-center gap-1.5 align-middle">
        <button
          type="button"
          onClick={handleOpenMail}
          title={isEn ? 'Send email' : 'E-Mail schreiben'}
          className="inline-flex items-center rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 hover:bg-emerald-100 transition-colors cursor-pointer"
        >
          <canvas
            ref={canvasRef}
            aria-label={isEn ? 'Protected email address' : 'Geschützte E-Mail-Adresse'}
            className="block"
          />
        </button>
        <button
          type="button"
          onClick={() => void handleCopyEmail()}
          title={isEn ? 'Copy email address' : 'E-Mail-Adresse kopieren'}
          className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-1.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
        >
          {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
        </button>
      </span>
    );
  }

  return (
    <div className="space-y-3">
      <div className="inline-block max-w-full overflow-x-auto rounded-xl border border-slate-200 bg-slate-50">
        <canvas
          ref={canvasRef}
          aria-label={
            isEn
              ? 'Responsible operator contact details (rendered as protected graphic)'
              : 'Kontaktdaten des Verantwortlichen (bot-geschützt als Grafik dargestellt)'
          }
          className="block"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleOpenMail}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors"
        >
          <Mail className="h-3.5 w-3.5" />
          {isEn ? 'Send email' : 'E-Mail schreiben'}
        </button>
        <button
          type="button"
          onClick={() => void handleCopyEmail()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-600" />
              {isEn ? 'Email copied' : 'E-Mail kopiert'}
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              {isEn ? 'Copy email' : 'E-Mail kopieren'}
            </>
          )}
        </button>
      </div>
    </div>
  );
}
