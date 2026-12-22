import { useEffect, useState } from 'react';
import {
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Clock,
  Image as ImageIcon,
  KeyRound,
  Plus,
  QrCode,
  Settings2,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import {
  generateSlotTimes,
  type BookingCalendar,
  type CalendarEmailTemplates,
  type CalendarMediaAsset,
  type CalendarStage,
  type CalendarStatus,
  type StartCodeDelivery,
  type StartCodeMode,
} from '../engine/calendarUtils';
import { slugifyTitle, type GameDefinition } from '../engine/schema';
import { useI18n } from '../i18n/I18nContext';
import { calendarRepository } from '../storage/calendarRepository';
import { CalendarStagesPanel } from './CalendarStagesPanel';

interface CalendarEditorModalProps {
  initial: BookingCalendar;
  games: GameDefinition[];
  onSave: (calendar: BookingCalendar) => Promise<BookingCalendar>;
  onClose: () => void;
}

type ModalTab = 'basics' | 'slots' | 'codes' | 'design' | 'stages';

const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;
const TEMPLATE_KEYS: Array<keyof CalendarEmailTemplates> = [
  'confirm',
  'confirmed',
  'reminder',
  'startCode',
  'cancel',
];
const PLACEHOLDERS = [
  '{{team}}',
  '{{team_size}}',
  '{{datum}}',
  '{{uhrzeit}}',
  '{{termin}}',
  '{{startcode}}',
  '{{treffpunkt}}',
  '{{cache}}',
  '{{gc_code}}',
  '{{bestaetigen_link}}',
  '{{storno_link}}',
  '{{stages_link}}',
  '{{grund}}',
];

export function CalendarEditorModal({
  initial,
  games,
  onSave,
  onClose,
}: CalendarEditorModalProps) {
  const { locale, t } = useI18n();
  const [cal, setCal] = useState<BookingCalendar>(initial);
  const [tab, setTab] = useState<ModalTab>('basics');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [genStart, setGenStart] = useState('18:00');
  const [genEnd, setGenEnd] = useState('22:00');
  const [genStep, setGenStep] = useState(60);
  const [newTime, setNewTime] = useState('20:00');
  const [newBlockedDate, setNewBlockedDate] = useState('');
  const [showTemplates, setShowTemplates] = useState(false);

  const [media, setMedia] = useState<CalendarMediaAsset[]>([]);
  const [stages, setStages] = useState<CalendarStage[]>([]);
  const [uploading, setUploading] = useState(false);

  const isPersisted = Boolean(cal.createdAt);

  useEffect(() => {
    if (!isPersisted) return;
    void calendarRepository.listMedia(cal.id).then(setMedia).catch(() => {});
    void calendarRepository.listStages(cal.id).then(setStages).catch(() => {});
  }, [cal.id, isPersisted]);

  const weekdayLabels: Record<number, string> =
    locale === 'en'
      ? { 1: 'Mon', 2: 'Tue', 3: 'Wed', 4: 'Thu', 5: 'Fri', 6: 'Sat', 0: 'Sun' }
      : { 1: 'Mo', 2: 'Di', 3: 'Mi', 4: 'Do', 5: 'Fr', 6: 'Sa', 0: 'So' };

  const patch = (partial: Partial<BookingCalendar>) => {
    setCal((prev) => ({ ...prev, ...partial }));
  };

  const toggleWeekday = (day: number) => {
    const exists = cal.schedule.weekdays.includes(day);
    const next = exists
      ? cal.schedule.weekdays.filter((d) => d !== day)
      : [...cal.schedule.weekdays, day];
    patch({ schedule: { ...cal.schedule, weekdays: next } });
  };

  const toggleOpenWeekday = (day: number) => {
    const exists = cal.openAccess.weekdays.includes(day);
    const next = exists
      ? cal.openAccess.weekdays.filter((d) => d !== day)
      : [...cal.openAccess.weekdays, day];
    patch({ openAccess: { ...cal.openAccess, weekdays: next } });
  };

  const handleGenerateTimes = () => {
    const generated = generateSlotTimes(genStart, genEnd, genStep);
    if (generated.length === 0) return;
    const merged = Array.from(new Set([...cal.schedule.slotTimes, ...generated])).sort();
    patch({ schedule: { ...cal.schedule, slotTimes: merged } });
  };

  const handleAddTime = () => {
    if (!/^\d{2}:\d{2}$/.test(newTime)) return;
    const merged = Array.from(new Set([...cal.schedule.slotTimes, newTime])).sort();
    patch({ schedule: { ...cal.schedule, slotTimes: merged } });
  };

  const handleRemoveTime = (time: string) => {
    patch({
      schedule: {
        ...cal.schedule,
        slotTimes: cal.schedule.slotTimes.filter((x) => x !== time),
      },
    });
  };

  const handleAddBlockedDate = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(newBlockedDate)) return;
    const merged = Array.from(new Set([...cal.schedule.blockedDates, newBlockedDate])).sort();
    patch({ schedule: { ...cal.schedule, blockedDates: merged } });
    setNewBlockedDate('');
  };

  const handleRemoveBlockedDate = (date: string) => {
    patch({
      schedule: {
        ...cal.schedule,
        blockedDates: cal.schedule.blockedDates.filter((d) => d !== date),
      },
    });
  };

  const persistCalendar = async (): Promise<BookingCalendar | null> => {
    if (!cal.title.trim()) {
      setTab('basics');
      setError(t('cal.errTitleRequired'));
      return null;
    }
    if (cal.schedule.weekdays.length === 0 || cal.schedule.slotTimes.length === 0) {
      setTab('slots');
      setError(t('cal.errSlotsRequired'));
      return null;
    }
    setError(null);
    setSaving(true);
    try {
      const saved = await onSave({
        ...cal,
        title: cal.title.trim(),
        slug: slugifyTitle(cal.slug || cal.title),
        gcCode: cal.gcCode.trim().toUpperCase(),
      });
      setCal(saved);
      return saved;
    } catch (err) {
      setError(err instanceof Error ? err.message : t('cal.errSaveFailed'));
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleUploadMedia = async (file: File | null) => {
    if (!file || !isPersisted) return;
    setUploading(true);
    setError(null);
    try {
      const uploaded = await calendarRepository.uploadMedia(cal.id, file);
      setMedia((prev) => [uploaded, ...prev]);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('cal.errSaveFailed'));
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteMedia = async (item: CalendarMediaAsset) => {
    await calendarRepository.deleteMedia(cal.id, item.id);
    setMedia((prev) => prev.filter((m) => m.id !== item.id));
    if (cal.backgroundMediaId === item.id) {
      patch({ backgroundMediaId: null, backgroundMediaUrl: null });
    }
    setStages((prev) =>
      prev.map((s) => ({
        ...s,
        backgroundMediaId: s.backgroundMediaId === item.id ? null : s.backgroundMediaId,
        audioMediaId: s.audioMediaId === item.id ? null : s.audioMediaId,
      }))
    );
  };

  const images = media.filter((m) => m.kind === 'image');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <CalendarDays className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {isPersisted ? t('cal.editor.editTitle') : t('cal.editor.newTitle')}
              </h2>
              <p className="text-xs text-slate-500">{t('cal.editor.subtitle')}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex gap-1 border-b border-slate-200 bg-slate-50 px-5 py-2 overflow-x-auto">
          {(
            [
              { id: 'basics', label: t('cal.editor.tabBasics'), icon: Settings2 },
              { id: 'slots', label: t('cal.editor.tabSlots'), icon: Clock },
              { id: 'codes', label: t('cal.editor.tabCodes'), icon: KeyRound },
              { id: 'design', label: t('cal.editor.tabDesign'), icon: ImageIcon },
              { id: 'stages', label: t('cal.editor.tabStages'), icon: QrCode },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-white hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          {tab === 'basics' && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {t('cal.field.title')}
                  </label>
                  <input
                    type="text"
                    value={cal.title}
                    onChange={(e) => patch({ title: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {t('cal.field.gcCode')}
                  </label>
                  <input
                    type="text"
                    placeholder="GC12345"
                    value={cal.gcCode}
                    onChange={(e) => patch({ gcCode: e.target.value.toUpperCase() })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {t('cal.field.slug')}
                  </label>
                  <input
                    type="text"
                    value={cal.slug}
                    onChange={(e) => patch({ slug: slugifyTitle(e.target.value) })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {t('common.status')}
                  </label>
                  <select
                    value={cal.status}
                    onChange={(e) => patch({ status: e.target.value as CalendarStatus })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="active">{t('cal.status.active')}</option>
                    <option value="maintenance">{t('cal.status.maintenance')}</option>
                    <option value="paused">{t('cal.status.paused')}</option>
                  </select>
                </div>
              </div>

              <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cal.bookingEnabled}
                  onChange={(e) => patch({ bookingEnabled: e.target.checked })}
                  className="mt-0.5 h-4 w-4 accent-emerald-600"
                />
                <div>
                  <div className="text-xs font-bold text-slate-800">
                    {t('cal.field.bookingEnabled')}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {t('cal.field.bookingEnabledHint')}
                  </div>
                </div>
              </label>

              {cal.status === 'maintenance' && (
                <div>
                  <label className="block text-xs font-semibold text-amber-700 mb-1">
                    {t('cal.field.maintenanceNote')}
                  </label>
                  <textarea
                    rows={2}
                    value={cal.maintenanceNote}
                    onChange={(e) => patch({ maintenanceNote: e.target.value })}
                    className="w-full rounded-lg border border-amber-300 bg-amber-50/50 px-3 py-2 text-sm"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {t('cal.field.meetingPoint')}
                </label>
                <input
                  type="text"
                  placeholder="N 51° 18.762 E 009° 28.782 / Parkplatz"
                  value={cal.meetingPoint}
                  onChange={(e) => patch({ meetingPoint: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {t('cal.field.description')}
                </label>
                <textarea
                  rows={3}
                  value={cal.description}
                  onChange={(e) => patch({ description: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {t('cal.field.linkedGame')}
                </label>
                <select
                  value={cal.gameId ?? ''}
                  onChange={(e) => patch({ gameId: e.target.value || null })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">{t('cal.field.noLinkedGame')}</option>
                  {games.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.meta.title}
                    </option>
                  ))}
                </select>
              </div>

              {/* Open access window without booking */}
              <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-4 space-y-3">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cal.openAccess.enabled}
                    onChange={(e) =>
                      patch({ openAccess: { ...cal.openAccess, enabled: e.target.checked } })
                    }
                    className="mt-0.5 h-4 w-4 accent-blue-600"
                  />
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      {t('cal.openAccess.title')}
                    </div>
                    <div className="text-[11px] text-slate-600">
                      {t('cal.openAccess.hint')}
                    </div>
                  </div>
                </label>

                {cal.openAccess.enabled && (
                  <div className="space-y-3 pt-1">
                    <div className="flex flex-wrap gap-1.5">
                      {WEEKDAY_ORDER.map((day) => {
                        const active = cal.openAccess.weekdays.includes(day);
                        return (
                          <button
                            key={day}
                            type="button"
                            onClick={() => toggleOpenWeekday(day)}
                            className={`rounded-lg px-2.5 py-1 text-xs font-bold border ${
                              active
                                ? 'border-blue-600 bg-blue-600 text-white'
                                : 'border-blue-200 bg-white text-slate-600'
                            }`}
                          >
                            {weekdayLabels[day]}
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                          {t('cal.slotGen.from')}
                        </label>
                        <input
                          type="time"
                          value={cal.openAccess.startTime}
                          onChange={(e) =>
                            patch({ openAccess: { ...cal.openAccess, startTime: e.target.value } })
                          }
                          className="w-full rounded-lg border border-blue-200 bg-white px-2 py-1 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                          {t('cal.slotGen.to')}
                        </label>
                        <input
                          type="time"
                          value={cal.openAccess.endTime}
                          onChange={(e) =>
                            patch({ openAccess: { ...cal.openAccess, endTime: e.target.value } })
                          }
                          className="w-full rounded-lg border border-blue-200 bg-white px-2 py-1 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                          {t('cal.openAccess.startDate')}
                        </label>
                        <input
                          type="date"
                          value={cal.openAccess.startDate}
                          onChange={(e) =>
                            patch({ openAccess: { ...cal.openAccess, startDate: e.target.value } })
                          }
                          className="w-full rounded-lg border border-blue-200 bg-white px-2 py-1 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                          {t('cal.openAccess.endDate')}
                        </label>
                        <input
                          type="date"
                          value={cal.openAccess.endDate}
                          onChange={(e) =>
                            patch({ openAccess: { ...cal.openAccess, endDate: e.target.value } })
                          }
                          className="w-full rounded-lg border border-blue-200 bg-white px-2 py-1 text-xs"
                        />
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                          {t('cal.openAccess.generalCode')}
                        </label>
                        <input
                          type="text"
                          placeholder={t('cal.openAccess.generalCodePlaceholder')}
                          value={cal.openAccess.generalCode}
                          onChange={(e) =>
                            patch({ openAccess: { ...cal.openAccess, generalCode: e.target.value } })
                          }
                          className="w-full rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                          {t('cal.openAccess.note')}
                        </label>
                        <input
                          type="text"
                          value={cal.openAccess.note}
                          onChange={(e) =>
                            patch({ openAccess: { ...cal.openAccess, note: e.target.value } })
                          }
                          className="w-full rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'slots' && (
            <div className="space-y-5">
              {!cal.bookingEnabled && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
                  {t('cal.field.bookingDisabledNote')}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-2">
                  {t('cal.field.weekdays')}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {WEEKDAY_ORDER.map((day) => {
                    const active = cal.schedule.weekdays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleWeekday(day)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-bold border transition-colors ${
                          active
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {weekdayLabels[day]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
                <div className="text-xs font-bold text-slate-700">{t('cal.slotGen.title')}</div>
                <div className="flex flex-wrap items-end gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-0.5">
                      {t('cal.slotGen.from')}
                    </label>
                    <input
                      type="time"
                      value={genStart}
                      onChange={(e) => setGenStart(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-0.5">
                      {t('cal.slotGen.to')}
                    </label>
                    <input
                      type="time"
                      value={genEnd}
                      onChange={(e) => setGenEnd(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-0.5">
                      {t('cal.slotGen.step')}
                    </label>
                    <select
                      value={genStep}
                      onChange={(e) => setGenStep(Number(e.target.value))}
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                    >
                      <option value={30}>30 min</option>
                      <option value={60}>60 min</option>
                      <option value={90}>90 min</option>
                      <option value={120}>120 min</option>
                      <option value={180}>180 min</option>
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={handleGenerateTimes}
                    className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-900"
                  >
                    {t('cal.slotGen.apply')}
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {cal.schedule.slotTimes.map((time) => (
                    <span
                      key={time}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2.5 py-1 text-xs font-mono font-semibold text-emerald-800"
                    >
                      {time}
                      <button
                        type="button"
                        onClick={() => handleRemoveTime(time)}
                        className="text-slate-400 hover:text-red-600"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="time"
                    value={newTime}
                    onChange={(e) => setNewTime(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddTime}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Plus className="h-3.5 w-3.5" /> {t('cal.slotGen.addSingle')}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {t('cal.field.duration')}
                  </label>
                  <input
                    type="number"
                    min={15}
                    max={720}
                    value={cal.slotDurationMinutes}
                    onChange={(e) => patch({ slotDurationMinutes: Number(e.target.value) || 60 })}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {t('cal.field.maxTeams')}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={cal.maxTeamsPerSlot}
                    onChange={(e) => patch({ maxTeamsPerSlot: Number(e.target.value) || 1 })}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {t('cal.field.maxPersons')}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={cal.maxPersonsPerTeam}
                    onChange={(e) => patch({ maxPersonsPerTeam: Number(e.target.value) || 6 })}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {t('cal.field.minLeadHours')}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={168}
                    value={cal.minLeadHours}
                    onChange={(e) =>
                      patch({ minLeadHours: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {t('cal.field.maxAdvanceDays')}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={180}
                    value={cal.maxAdvanceDays}
                    onChange={(e) => patch({ maxAdvanceDays: Number(e.target.value) || 30 })}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {t('cal.field.blockedDates')}
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="date"
                      value={newBlockedDate}
                      onChange={(e) => setNewBlockedDate(e.target.value)}
                      className="flex-1 rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleAddBlockedDate}
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {cal.schedule.blockedDates.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {cal.schedule.blockedDates.map((d) => (
                    <span
                      key={d}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-mono text-red-700"
                    >
                      {d}
                      <button type="button" onClick={() => handleRemoveBlockedDate(d)}>
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'codes' && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {t('cal.field.startCodeMode')}
                  </label>
                  <select
                    value={cal.startCodeMode}
                    onChange={(e) => patch({ startCodeMode: e.target.value as StartCodeMode })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="per_booking">{t('cal.codeMode.perBooking')}</option>
                    <option value="fixed">{t('cal.codeMode.fixed')}</option>
                    <option value="none">{t('cal.codeMode.none')}</option>
                  </select>
                </div>

                {cal.startCodeMode === 'per_booking' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      {t('cal.field.startCodePrefix')}
                    </label>
                    <input
                      type="text"
                      maxLength={12}
                      value={cal.startCodePrefix}
                      onChange={(e) => patch({ startCodePrefix: e.target.value.toUpperCase() })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase"
                    />
                  </div>
                )}

                {cal.startCodeMode === 'fixed' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      {t('cal.field.fixedStartCode')}
                    </label>
                    <input
                      type="text"
                      value={cal.fixedStartCode}
                      onChange={(e) => patch({ fixedStartCode: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                )}
              </div>

              {cal.startCodeMode !== 'none' && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      {t('cal.field.codeDelivery')}
                    </label>
                    <select
                      value={cal.startCodeDelivery}
                      onChange={(e) =>
                        patch({ startCodeDelivery: e.target.value as StartCodeDelivery })
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    >
                      <option value="immediate">{t('cal.delivery.immediate')}</option>
                      <option value="before_slot">{t('cal.delivery.beforeSlot')}</option>
                    </select>
                  </div>
                  {cal.startCodeDelivery === 'before_slot' && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        {t('cal.field.codeHoursBefore')}
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={72}
                        value={cal.startCodeHoursBefore}
                        onChange={(e) =>
                          patch({ startCodeHoursBefore: Math.max(1, Number(e.target.value) || 2) })
                        }
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cal.requireEmailConfirm}
                    onChange={(e) => patch({ requireEmailConfirm: e.target.checked })}
                    className="mt-0.5 h-4 w-4 accent-emerald-600"
                  />
                  <div>
                    <div className="text-xs font-semibold text-slate-800">
                      {t('cal.field.doubleOptIn')}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {t('cal.field.doubleOptInHint')}
                    </div>
                  </div>
                </label>

                <div className="grid gap-3 sm:grid-cols-3 pt-1">
                  {cal.requireEmailConfirm && (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        {t('cal.field.pendingExpireMin')}
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={1440}
                        value={cal.pendingExpireMinutes}
                        onChange={(e) =>
                          patch({ pendingExpireMinutes: Number(e.target.value) || 30 })
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                      />
                    </div>
                  )}
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      {t('cal.field.reminderHours')}
                    </label>
                    <select
                      value={cal.reminderHoursBefore}
                      onChange={(e) => patch({ reminderHoursBefore: Number(e.target.value) })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                    >
                      <option value={0}>{t('cal.reminderOff')}</option>
                      <option value={2}>2 h</option>
                      <option value={6}>6 h</option>
                      <option value={12}>12 h</option>
                      <option value={24}>24 h</option>
                      <option value={48}>48 h</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      {t('cal.field.retentionDays')}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={cal.retentionDays}
                      onChange={(e) => patch({ retentionDays: Number(e.target.value) || 30 })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                    />
                  </div>
                </div>
              </div>

              {/* Custom email templates */}
              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowTemplates((v) => !v)}
                  className="w-full flex items-center justify-between px-4 py-3 text-left text-xs font-bold text-slate-800 hover:bg-slate-50"
                >
                  <span>{t('cal.mailTpl.title')}</span>
                  {showTemplates ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                </button>
                {showTemplates && (
                  <div className="border-t border-slate-200 p-4 space-y-4">
                    <p className="text-[11px] text-slate-500">{t('cal.mailTpl.hint')}</p>
                    <div className="flex flex-wrap gap-1">
                      {PLACEHOLDERS.map((ph) => (
                        <code
                          key={ph}
                          className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-mono text-slate-700"
                        >
                          {ph}
                        </code>
                      ))}
                    </div>
                    {TEMPLATE_KEYS.map((key) => (
                      <div key={key} className="space-y-1.5 rounded-lg bg-slate-50 p-3 border border-slate-200">
                        <div className="text-xs font-bold text-slate-800">
                          {t(`cal.mailTpl.${key}`)}
                        </div>
                        <input
                          type="text"
                          placeholder={t('cal.mailTpl.subjectPlaceholder')}
                          value={cal.emailTemplates[key].subject}
                          onChange={(e) =>
                            patch({
                              emailTemplates: {
                                ...cal.emailTemplates,
                                [key]: { ...cal.emailTemplates[key], subject: e.target.value },
                              },
                            })
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <textarea
                          rows={3}
                          placeholder={t('cal.mailTpl.bodyPlaceholder')}
                          value={cal.emailTemplates[key].body}
                          onChange={(e) =>
                            patch({
                              emailTemplates: {
                                ...cal.emailTemplates,
                                [key]: { ...cal.emailTemplates[key], body: e.target.value },
                              },
                            })
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'design' && (
            <div className="space-y-5">
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-slate-900">{t('cal.texts.title')}</h3>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {t('cal.texts.intro')}
                  </label>
                  <textarea
                    rows={2}
                    value={cal.customTexts.intro}
                    onChange={(e) =>
                      patch({ customTexts: { ...cal.customTexts, intro: e.target.value } })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {t('cal.texts.rules')}
                  </label>
                  <textarea
                    rows={2}
                    value={cal.customTexts.rules}
                    onChange={(e) =>
                      patch({ customTexts: { ...cal.customTexts, rules: e.target.value } })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {t('cal.texts.confirmation')}
                  </label>
                  <textarea
                    rows={2}
                    value={cal.customTexts.confirmation}
                    onChange={(e) =>
                      patch({ customTexts: { ...cal.customTexts, confirmation: e.target.value } })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {t('cal.texts.footer')}
                  </label>
                  <input
                    type="text"
                    value={cal.customTexts.footer}
                    onChange={(e) =>
                      patch({ customTexts: { ...cal.customTexts, footer: e.target.value } })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="border-t border-slate-200 pt-4 space-y-3">
                <h3 className="text-sm font-bold text-slate-900">{t('cal.media.title')}</h3>
                {!isPersisted ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                    <span>{t('cal.media.saveFirstHint')}</span>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void persistCalendar()}
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      {t('cal.media.saveNowBtn')}
                    </button>
                  </div>
                ) : (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        {t('cal.media.bgSelect')}
                      </label>
                      <select
                        value={cal.backgroundMediaId ?? ''}
                        onChange={(e) => {
                          const nextId = e.target.value || null;
                          const url = nextId ? media.find((m) => m.id === nextId)?.url ?? null : null;
                          patch({ backgroundMediaId: nextId, backgroundMediaUrl: url });
                        }}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      >
                        <option value="">{t('cal.media.noBg')}</option>
                        {images.map((img) => (
                          <option key={img.id} value={img.id}>
                            {img.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800">
                        <Upload className="h-3.5 w-3.5" />
                        {uploading ? t('common.loading') : t('cal.media.uploadBtn')}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/gif,audio/mpeg,audio/wav,audio/ogg,audio/mp4"
                          className="hidden"
                          onChange={(e) => {
                            void handleUploadMedia(e.target.files?.[0] ?? null);
                            e.target.value = '';
                          }}
                        />
                      </label>
                      <span className="text-[11px] text-slate-500">{t('cal.media.formatsHint')}</span>
                    </div>

                    {media.length > 0 && (
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {media.map((m) => (
                          <div
                            key={m.id}
                            className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-2.5"
                          >
                            {m.kind === 'image' ? (
                              <img
                                src={m.url}
                                alt={m.label}
                                className="h-12 w-12 rounded-lg object-cover shrink-0 border border-slate-200"
                              />
                            ) : (
                              <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-blue-100 text-blue-700 shrink-0">
                                <Volume2 className="h-5 w-5" />
                              </span>
                            )}
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="truncate text-xs font-bold text-slate-800">
                                {m.label}
                              </div>
                              {m.kind === 'audio' && (
                                <audio controls src={m.url} className="h-7 w-full" />
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleDeleteMedia(m)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )}

          {tab === 'stages' && (
            !isPersisted ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900">
                <span>{t('cal.media.saveFirstHint')}</span>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void persistCalendar()}
                  className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  {t('cal.media.saveNowBtn')}
                </button>
              </div>
            ) : (
              <CalendarStagesPanel
                calendar={cal}
                media={media}
                stages={stages}
                onStagesChange={setStages}
              />
            )
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            {t('common.cancel')}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={async () => {
              const saved = await persistCalendar();
              if (saved) onClose();
            }}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {saving ? t('common.saving') : t('common.save')}
          </button>
        </div>
      </div>
    </div>
  );
}
