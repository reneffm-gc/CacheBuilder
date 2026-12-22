import { useState } from 'react';
import { CalendarDays, Clock, KeyRound, Plus, Settings2, Trash2, X } from 'lucide-react';
import {
  generateSlotTimes,
  type BookingCalendar,
  type CalendarStatus,
  type StartCodeDelivery,
  type StartCodeMode,
} from '../engine/calendarUtils';
import { slugifyTitle, type GameDefinition } from '../engine/schema';
import { useI18n } from '../i18n/I18nContext';

interface CalendarEditorModalProps {
  initial: BookingCalendar;
  games: GameDefinition[];
  onSave: (calendar: BookingCalendar) => Promise<void>;
  onClose: () => void;
}

type ModalTab = 'basics' | 'slots' | 'codes';

const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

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

  const handleSubmit = async () => {
    if (!cal.title.trim()) {
      setTab('basics');
      setError(t('cal.errTitleRequired'));
      return;
    }
    if (cal.schedule.weekdays.length === 0 || cal.schedule.slotTimes.length === 0) {
      setTab('slots');
      setError(t('cal.errSlotsRequired'));
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onSave({
        ...cal,
        title: cal.title.trim(),
        slug: slugifyTitle(cal.slug || cal.title),
        gcCode: cal.gcCode.trim().toUpperCase(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : t('cal.errSaveFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <CalendarDays className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {initial.createdAt ? t('cal.editor.editTitle') : t('cal.editor.newTitle')}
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
            </div>
          )}

          {tab === 'slots' && (
            <div className="space-y-5">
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
                    onChange={(e) => patch({ minLeadHours: Math.max(0, Number(e.target.value) || 0) })}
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
            </div>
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
            onClick={() => void handleSubmit()}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {saving ? t('common.saving') : t('common.save')}
          </button>
        </div>
      </div>
    </div>
  );
}
