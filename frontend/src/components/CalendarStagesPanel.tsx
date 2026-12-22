import { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Lock,
  Plus,
  Printer,
  QrCode,
  Save,
  Trash2,
  Volume2,
} from 'lucide-react';
import QRCode from 'qrcode';
import {
  createEmptyStage,
  printCalendarStageQrSheet,
  type BookingCalendar,
  type CalendarMediaAsset,
  type CalendarStage,
  type CalendarStageType,
} from '../engine/calendarUtils';
import { useI18n } from '../i18n/I18nContext';
import { calendarRepository } from '../storage/calendarRepository';

interface CalendarStagesPanelProps {
  calendar: BookingCalendar;
  media: CalendarMediaAsset[];
  stages: CalendarStage[];
  onStagesChange: (next: CalendarStage[]) => void;
}

export function CalendarStagesPanel({
  calendar,
  media,
  stages,
  onStagesChange,
}: CalendarStagesPanelProps) {
  const { locale, t } = useI18n();
  const [savingId, setSavingId] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const images = media.filter((m) => m.kind === 'image');
  const audios = media.filter((m) => m.kind === 'audio');
  const portalUrl = `${window.location.origin}/book/${calendar.slug}/stages`;

  const flash = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 2200);
  };

  const handleAddStage = async (stageType: CalendarStageType) => {
    const draft = createEmptyStage(calendar.id, stageType, stages.length);
    setSavingId(draft.id);
    try {
      const saved = await calendarRepository.saveStage(calendar.id, draft);
      onStagesChange([...stages, saved]);
    } finally {
      setSavingId(null);
    }
  };

  const patchLocal = (stageId: string, partial: Partial<CalendarStage>) => {
    onStagesChange(stages.map((s) => (s.id === stageId ? { ...s, ...partial } : s)));
  };

  const handleSaveStage = async (stage: CalendarStage) => {
    if (!stage.title.trim()) return;
    setSavingId(stage.id);
    try {
      const saved = await calendarRepository.saveStage(calendar.id, stage);
      onStagesChange(stages.map((s) => (s.id === saved.id ? saved : s)));
      flash(t('cal.stages.saved'));
    } finally {
      setSavingId(null);
    }
  };

  const handleDeleteStage = async (stage: CalendarStage) => {
    if (!window.confirm(t('cal.stages.deleteConfirm', { title: stage.title }))) return;
    await calendarRepository.deleteStage(calendar.id, stage.id);
    onStagesChange(stages.filter((s) => s.id !== stage.id));
  };

  const handleCopyUrl = (url: string, key: string) => {
    navigator.clipboard?.writeText(url);
    setCopiedToken(key);
    window.setTimeout(() => setCopiedToken(null), 1600);
  };

  const handleDownloadQrPng = async (stage: CalendarStage) => {
    const url = `${window.location.origin}/book/${calendar.slug}/stage/${stage.qrToken}`;
    const dataUrl = await QRCode.toDataURL(url, { width: 420, margin: 2 });
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `qr-${calendar.slug}-${stage.stageType}-${stage.sortOrder + 1}.png`;
    a.click();
  };

  const stageTypeColor: Record<CalendarStageType, string> = {
    start: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    waypoint: 'bg-blue-50 text-blue-700 border-blue-200',
    hint: 'bg-amber-50 text-amber-700 border-amber-200',
    final: 'bg-purple-50 text-purple-700 border-purple-200',
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
        <div className="space-y-0.5 min-w-0">
          <div className="text-xs font-bold text-slate-800">{t('cal.stages.portalTitle')}</div>
          <div className="truncate font-mono text-[11px] text-slate-500">{portalUrl}</div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => handleCopyUrl(portalUrl, 'portal')}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            {copiedToken === 'portal' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedToken === 'portal' ? t('cal.copied') : t('cal.copyLink')}
          </button>
          <a
            href={portalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            {t('cal.stages.openPortal')}
          </a>
          <button
            type="button"
            disabled={stages.length === 0}
            onClick={() => void printCalendarStageQrSheet(calendar, stages, window.location.origin, locale)}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
          >
            <Printer className="h-3.5 w-3.5" />
            {t('cal.stages.printQrBtn')}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {(['start', 'waypoint', 'hint', 'final'] as CalendarStageType[]).map((type) => (
          <button
            key={type}
            type="button"
            onClick={() => void handleAddStage(type)}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
          >
            <Plus className="h-3.5 w-3.5" />
            {t(`cal.stageType.${type}`)}
          </button>
        ))}
        {notice && (
          <span className="ml-auto text-xs font-semibold text-emerald-700">{notice}</span>
        )}
      </div>

      {stages.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">
          {t('cal.stages.empty')}
        </div>
      ) : (
        <div className="space-y-3">
          {stages.map((stage) => {
            const stageUrl = `${window.location.origin}/book/${calendar.slug}/stage/${stage.qrToken}`;
            return (
              <div
                key={stage.id}
                className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={stage.stageType}
                    onChange={(e) =>
                      patchLocal(stage.id, { stageType: e.target.value as CalendarStageType })
                    }
                    className={`rounded-lg border px-2 py-1 text-xs font-bold ${stageTypeColor[stage.stageType]}`}
                  >
                    <option value="start">{t('cal.stageType.start')}</option>
                    <option value="waypoint">{t('cal.stageType.waypoint')}</option>
                    <option value="hint">{t('cal.stageType.hint')}</option>
                    <option value="final">{t('cal.stageType.final')}</option>
                  </select>
                  <input
                    type="text"
                    value={stage.title}
                    onChange={(e) => patchLocal(stage.id, { title: e.target.value })}
                    className="flex-1 min-w-[160px] rounded-lg border border-slate-300 px-2.5 py-1 text-sm font-bold"
                  />
                  <input
                    type="number"
                    title={t('cal.stages.sortOrder')}
                    value={stage.sortOrder}
                    onChange={(e) =>
                      patchLocal(stage.id, { sortOrder: Number(e.target.value) || 0 })
                    }
                    className="w-16 rounded-lg border border-slate-300 px-2 py-1 text-xs"
                  />
                  <span
                    title={t('cal.stages.views')}
                    className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-600"
                  >
                    <Eye className="h-3 w-3" /> {stage.viewsCount ?? 0}
                  </span>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                      {t('cal.stages.activationCode')}
                    </label>
                    <input
                      type="text"
                      placeholder={t('cal.stages.activationCodePlaceholder')}
                      value={stage.activationCode}
                      onChange={(e) => patchLocal(stage.id, { activationCode: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                    />
                  </div>
                  <div className="flex flex-wrap items-end gap-3 pb-1 text-xs text-slate-700">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={stage.codeCaseSensitive}
                        onChange={(e) =>
                          patchLocal(stage.id, { codeCaseSensitive: e.target.checked })
                        }
                        className="accent-emerald-600"
                      />
                      {t('cal.stages.caseSensitive')}
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={stage.requireAccessCode}
                        onChange={(e) =>
                          patchLocal(stage.id, { requireAccessCode: e.target.checked })
                        }
                        className="accent-amber-600"
                      />
                      <Lock className="h-3 w-3 text-amber-600" />
                      {t('cal.stages.requireAccessCode')}
                    </label>
                  </div>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                      {t('cal.stages.body')}
                    </label>
                    <textarea
                      rows={3}
                      value={stage.body}
                      onChange={(e) => patchLocal(stage.id, { body: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                      {t('cal.stages.spoiler')}
                    </label>
                    <textarea
                      rows={3}
                      value={stage.spoilerText}
                      onChange={(e) => patchLocal(stage.id, { spoilerText: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                      {t('cal.stages.bgImage')}
                    </label>
                    <select
                      value={stage.backgroundMediaId ?? ''}
                      onChange={(e) =>
                        patchLocal(stage.id, { backgroundMediaId: e.target.value || null })
                      }
                      className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                    >
                      <option value="">{t('cal.stages.bgFallback')}</option>
                      {images.map((img) => (
                        <option key={img.id} value={img.id}>
                          {img.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-600 mb-0.5">
                      <Volume2 className="h-3 w-3" /> {t('cal.stages.audio')}
                    </label>
                    <select
                      value={stage.audioMediaId ?? ''}
                      onChange={(e) =>
                        patchLocal(stage.id, { audioMediaId: e.target.value || null })
                      }
                      className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                    >
                      <option value="">{t('cal.stages.noAudio')}</option>
                      {audios.map((aud) => (
                        <option key={aud.id} value={aud.id}>
                          {aud.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopyUrl(stageUrl, stage.qrToken)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                    >
                      <QrCode className="h-3 w-3" />
                      {copiedToken === stage.qrToken ? t('cal.copied') : t('cal.stages.copyQrUrl')}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDownloadQrPng(stage)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                    >
                      <Download className="h-3 w-3" /> PNG
                    </button>
                    <a
                      href={stageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                    >
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={savingId === stage.id}
                      onClick={() => void handleSaveStage(stage)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {t('common.save')}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteStage(stage)}
                      className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
