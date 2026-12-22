import { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileArchive,
  FileJson,
  Info,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import {
  createEmptyGame,
  generateId,
  normalizeGameDefinition,
  type GameDefinition,
} from '../engine/schema';
import { importUrwigoUpload } from '../engine/urwigoFileImport';
import type { UrwigoImportReport } from '../engine/urwigoImporter';
import { useI18n } from '../i18n/I18nContext';
import { gameRepository } from '../storage/repository';

interface ImportGameModalProps {
  allowUrwigoImport?: boolean;
  onClose: () => void;
  onImported: (game: GameDefinition) => Promise<void> | void;
  onOpenEditor: (gameId: string) => void;
}

export function ImportGameModal({
  allowUrwigoImport = false,
  onClose,
  onImported,
  onOpenEditor,
}: ImportGameModalProps) {
  const { t } = useI18n();
  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const urwigoInputRef = useRef<HTMLInputElement | null>(null);

  const [busy, setBusy] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [importedGame, setImportedGame] = useState<GameDefinition | null>(null);
  const [report, setReport] = useState<UrwigoImportReport | null>(null);

  const handleJsonFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setBusy(true);
    setError(null);
    setProgressText(t('importModal.importing'));
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<GameDefinition>;
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        !parsed.meta?.title ||
        !Array.isArray(parsed.zones)
      ) {
        setError(t('dashboard.importInvalid'));
        return;
      }
      const imported = normalizeGameDefinition({
        ...createEmptyGame(parsed.meta.title),
        ...(parsed as GameDefinition),
        id: parsed.id || generateId('game'),
        slug: parsed.slug || generateId('spiel'),
      });
      const saved = await gameRepository.saveGame(imported);
      await onImported(saved);
      onClose();
    } catch {
      setError(t('dashboard.importError'));
    } finally {
      setBusy(false);
      setProgressText('');
    }
  };

  const handleUrwigoFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!allowUrwigoImport || !file) return;

    setBusy(true);
    setError(null);
    setProgressText(t('importModal.importing'));
    try {
      const result = await importUrwigoUpload(file, {
        saveGame: (g) => gameRepository.saveGame(g),
        uploadMedia: gameRepository.uploadMedia
          ? (gameId, mediaFile) => gameRepository.uploadMedia!(gameId, mediaFile)
          : undefined,
        onProgress: (step) => setProgressText(step),
      });
      setImportedGame(result.game);
      setReport(result.report);
      await onImported(result.game);
    } catch (err) {
      if (err instanceof Error && err.message === 'NO_URWIGO_IN_ZIP') {
        setError(t('importModal.errorNoUrwigoInZip'));
      } else if (err instanceof Error && err.message) {
        setError(`${t('importModal.errorInvalidUrwigo')} (${err.message})`);
      } else {
        setError(t('importModal.errorInvalidUrwigo'));
      }
    } finally {
      setBusy(false);
      setProgressText('');
    }
  };

  return (
    <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div
        className={`w-full ${
          allowUrwigoImport ? 'max-w-xl' : 'max-w-md'
        } max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-xl space-y-4`}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {report ? t('importModal.reportTitle') : t('importModal.title')}
            </h2>
            {!report && (
              <p className="mt-0.5 text-xs text-slate-500">
                {allowUrwigoImport
                  ? t('importModal.subtitle')
                  : t('importModal.subtitleJsonOnly')}
              </p>
            )}
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label={t('common.close')}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {report && importedGame ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              <p className="leading-relaxed">
                {t('importModal.reportSuccess', { title: report.title })}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { label: t('importModal.statsZones'), value: report.zonesCount },
                { label: t('importModal.statsItems'), value: report.itemsCount },
                { label: t('importModal.statsChars'), value: report.charactersCount },
                { label: t('importModal.statsTasks'), value: report.tasksCount },
                { label: t('importModal.statsInputs'), value: report.inputsCount },
                { label: t('importModal.statsDialogs'), value: report.dialogsCount },
                { label: t('importModal.statsRules'), value: report.rulesCount },
                {
                  label: t('importModal.statsMedia'),
                  value: `${report.mediaImportedCount}/${report.mediaReferencedCount}`,
                },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-center"
                >
                  <div className="text-base font-bold text-slate-900">{stat.value}</div>
                  <div className="text-[11px] font-medium text-slate-500">{stat.label}</div>
                </div>
              ))}
            </div>

            {report.missingMedia.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                  {t('importModal.missingMediaTitle', { count: report.missingMedia.length })}
                </div>
                <p className="text-[11px] text-amber-800">{t('importModal.missingMediaHint')}</p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {report.missingMedia.map((name) => (
                    <span
                      key={name}
                      className="rounded-md bg-white/80 px-2 py-0.5 font-mono text-[11px] text-amber-900 border border-amber-200"
                    >
                      {name}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {report.warnings.length > 0 && (
              <div className="rounded-xl border border-blue-200 bg-blue-50 p-3.5 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-blue-900">
                  <Info className="h-4 w-4 shrink-0 text-blue-600" />
                  {t('importModal.warningsTitle')}
                </div>
                <ul className="list-disc space-y-1 pl-4 text-[11px] text-blue-900">
                  {report.warnings.map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                {t('common.close')}
              </button>
              <button
                type="button"
                onClick={() => onOpenEditor(importedGame.id)}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                {t('importModal.openEditor')}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <input
              ref={jsonInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleJsonFile}
              className="hidden"
            />
            {allowUrwigoImport && (
              <input
                ref={urwigoInputRef}
                type="file"
                accept=".urwigo,.zip,.xml,application/zip,application/xml,text/xml"
                onChange={handleUrwigoFile}
                className="hidden"
              />
            )}

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
                {error}
              </div>
            )}

            {busy ? (
              <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-8 text-center">
                <Loader2 className="h-7 w-7 animate-spin text-emerald-600" />
                <div className="text-sm font-semibold text-slate-900">
                  {t('importModal.importing')}
                </div>
                {progressText && (
                  <p className="text-xs text-slate-500">{progressText}</p>
                )}
              </div>
            ) : (
              <div className={allowUrwigoImport ? 'grid gap-3 sm:grid-cols-2' : 'grid gap-3'}>
                <button
                  type="button"
                  onClick={() => jsonInputRef.current?.click()}
                  className="flex flex-col items-start gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-left transition-all hover:border-emerald-400 hover:bg-emerald-50/50 hover:shadow-sm"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                    <FileJson className="h-5 w-5" />
                  </span>
                  <div className="text-sm font-bold text-slate-900">
                    {t('importModal.jsonTitle')}
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600">
                    {t('importModal.jsonDesc')}
                  </p>
                  <span className="mt-auto inline-flex items-center gap-1 pt-2 text-xs font-semibold text-emerald-700">
                    <Upload className="h-3.5 w-3.5" /> {t('importModal.chooseFile')}
                  </span>
                </button>

                {allowUrwigoImport && (
                  <button
                    type="button"
                    onClick={() => urwigoInputRef.current?.click()}
                    className="flex flex-col items-start gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-left transition-all hover:border-blue-400 hover:bg-blue-50/50 hover:shadow-sm"
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
                        <FileArchive className="h-5 w-5" />
                      </span>
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800">
                        Admin
                      </span>
                    </div>
                    <div className="text-sm font-bold text-slate-900">
                      {t('importModal.urwigoTitle')}
                    </div>
                    <p className="text-xs leading-relaxed text-slate-600">
                      {t('importModal.urwigoDesc')}
                    </p>
                    <span className="mt-auto inline-flex items-center gap-1 pt-2 text-xs font-semibold text-blue-700">
                      <Upload className="h-3.5 w-3.5" /> {t('importModal.chooseFile')}
                    </span>
                  </button>
                )}
              </div>
            )}

            {!busy && allowUrwigoImport && (
              <p className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] leading-relaxed text-slate-600">
                {t('importModal.urwigoHint')}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
