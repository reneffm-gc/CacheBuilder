import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  Download,
  QrCode,
  Save,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import type { RuntimeState } from '../engine/runtime';
import type { GameDefinition } from '../engine/schema';
import { useI18n } from '../i18n/I18nContext';
import {
  buildBackupFilename,
  createBackupFileContent,
  encodeSaveState,
  parseBackupFileText,
  type SaveTransferErrorCode,
} from '../storage/saveTransfer';

interface SaveTransferModalProps {
  game: GameDefinition;
  state: RuntimeState;
  onRestoreState: (restored: RuntimeState) => void;
  onClose: () => void;
}

const MAX_QR_URL_LENGTH = 2200;

export function SaveTransferModal({
  game,
  state,
  onRestoreState,
  onClose,
}: SaveTransferModalProps) {
  const { locale, t } = useI18n();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [tab, setTab] = useState<'export' | 'import'>('export');

  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrTooLarge, setQrTooLarge] = useState(false);
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);

  const [importError, setImportError] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    state: RuntimeState;
    exportedAt?: string;
    fileName: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    setQrDataUrl(null);
    setQrTooLarge(false);

    encodeSaveState(state)
      .then((token) => {
        if (!active) return;
        const url = `${window.location.origin}${window.location.pathname}#save=${token}`;
        if (url.length > MAX_QR_URL_LENGTH) {
          setQrTooLarge(true);
          return;
        }
        return QRCode.toDataURL(url, {
          width: 260,
          margin: 2,
          errorCorrectionLevel: 'M',
          color: { dark: '#0f172a', light: '#ffffff' },
        }).then((dataUrl) => {
          if (active) setQrDataUrl(dataUrl);
        });
      })
      .catch(() => {
        if (active) setQrTooLarge(true);
      });

    return () => {
      active = false;
    };
  }, [state]);

  const mapError = (code: SaveTransferErrorCode) =>
    code === 'wrong_game'
      ? t('player.transfer.errorWrongGame')
      : t('player.transfer.errorCorrupt');

  const handleDownloadCbb = async () => {
    try {
      const content = await createBackupFileContent(game, state);
      const filename = buildBackupFilename(game.meta.title);
      const blob = new Blob([content], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setExportFeedback(t('player.transfer.downloadedToast', { file: filename }));
    } catch {
      setExportFeedback(t('player.transfer.errorCorrupt'));
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImportError(null);
    setPendingImport(null);

    try {
      const text = await file.text();
      const result = await parseBackupFileText(text, game.id);
      if (!result.ok) {
        setImportError(mapError(result.error));
        return;
      }
      setPendingImport({
        state: result.state,
        exportedAt: result.exportedAt,
        fileName: file.name,
      });
    } catch {
      setImportError(t('player.transfer.errorCorrupt'));
    }
  };

  const completedTasks = (st: RuntimeState) =>
    Object.values(st.taskStates).filter((s) => s === 'completed').length;

  return (
    <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-4">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Save className="h-4 w-4 text-emerald-600 shrink-0" />
              {t('player.transfer.title')}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">{t('player.transfer.subtitle')}</p>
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

        <div className="grid grid-cols-2 gap-1 border-b border-slate-100 bg-slate-50 p-1.5">
          <button
            type="button"
            onClick={() => setTab('export')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors ${
              tab === 'export'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <QrCode className="h-3.5 w-3.5" />
            {t('player.transfer.tabExport')}
          </button>
          <button
            type="button"
            onClick={() => setTab('import')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors ${
              tab === 'import'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Upload className="h-3.5 w-3.5" />
            {t('player.transfer.tabImport')}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {tab === 'export' ? (
            <>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
                  {t('player.transfer.qrTitle')}
                </h3>
                <p className="text-xs text-slate-600">{t('player.transfer.qrHint')}</p>
                {qrTooLarge ? (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    {t('player.transfer.qrTooLarge')}
                  </div>
                ) : qrDataUrl ? (
                  <div className="mx-auto inline-block rounded-xl border border-slate-200 bg-white dark:bg-white p-2 shadow-xs">
                    <img
                      src={qrDataUrl}
                      alt={t('player.transfer.qrTitle')}
                      className="h-52 w-52 block"
                    />
                  </div>
                ) : (
                  <div className="mx-auto flex h-52 w-52 items-center justify-center rounded-xl bg-slate-100 text-xs text-slate-500">
                    {t('common.loading')}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
                  {t('player.transfer.downloadTitle')}
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {t('player.transfer.downloadHint')}
                </p>
                <button
                  type="button"
                  onClick={() => void handleDownloadCbb()}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 transition-colors"
                >
                  <Download className="h-4 w-4" />
                  {t('player.transfer.downloadBtn')}
                </button>
                {exportFeedback && (
                  <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 break-all">
                    {exportFeedback}
                  </p>
                )}
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center space-y-3">
                <h3 className="text-sm font-bold text-slate-900">
                  {t('player.transfer.importTitle')}
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {t('player.transfer.importHint')}
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".cbb,.json,text/plain"
                  className="hidden"
                  onChange={(e) => void handleFileChange(e)}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <Upload className="h-4 w-4" />
                  {t('player.transfer.chooseFileBtn')}
                </button>
              </div>

              {importError && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <span>{importError}</span>
                </div>
              )}

              {pendingImport && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-3">
                  <div className="flex items-start gap-2 text-emerald-900">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <div className="min-w-0 space-y-0.5 text-xs">
                      <div className="font-bold">{t('player.transfer.previewTitle')}</div>
                      <div className="font-mono text-[11px] truncate text-emerald-800">
                        {pendingImport.fileName}
                      </div>
                      <div className="text-emerald-800">
                        {t('player.transfer.previewSummary', {
                          zones: pendingImport.state.visitedZoneIds.length,
                          tasks: completedTasks(pendingImport.state),
                          notes: pendingImport.state.notes.length,
                        })}
                      </div>
                      {pendingImport.exportedAt && (
                        <div className="text-[11px] text-emerald-700">
                          {new Date(pendingImport.exportedAt).toLocaleString(
                            locale === 'en' ? 'en-US' : 'de-DE',
                            { dateStyle: 'short', timeStyle: 'short' }
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onRestoreState(pendingImport.state);
                        onClose();
                      }}
                      className="flex-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      {t('player.transfer.applyBtn')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingImport(null)}
                      className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {t('player.transfer.discardBtn')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
