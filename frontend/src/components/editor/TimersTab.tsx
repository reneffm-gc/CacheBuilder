import { Plus, Trash2 } from 'lucide-react';
import { generateId, type GameDefinition, type TimerDef } from '../../engine/schema';
import { useI18n } from '../../i18n/I18nContext';

interface TimersTabProps {
  game: GameDefinition;
  updateGame: (updater: (prev: GameDefinition) => GameDefinition) => void;
}

export function formatTimerSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function TimersTab({ game, updateGame }: TimersTabProps) {
  const { t } = useI18n();

  const addTimer = () => {
    const timer: TimerDef = {
      id: generateId('timer'),
      name: `${t('common.timer')} ${game.timers.length + 1}`,
      durationSeconds: 60,
      mode: 'countdown',
      autoStart: false,
    };
    updateGame((g) => ({ ...g, timers: [...g.timers, timer] }));
  };

  const patchTimer = (timerId: string, updater: (tm: TimerDef) => TimerDef) => {
    updateGame((g) => ({
      ...g,
      timers: g.timers.map((tm) => (tm.id === timerId ? updater(tm) : tm)),
    }));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">{t('timers.title')}</h2>
          <p className="text-xs text-slate-500">{t('timers.subtitle')}</p>
        </div>
        <button
          type="button"
          onClick={addTimer}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" /> {t('timers.add')}
        </button>
      </div>

      {game.timers.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          {t('timers.empty')}
        </div>
      ) : (
        <div className="space-y-3">
          {game.timers.map((timer) => (
            <div
              key={timer.id}
              className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <input
                type="text"
                value={timer.name}
                onChange={(e) => patchTimer(timer.id, (tm) => ({ ...tm, name: e.target.value }))}
                className="w-48 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold"
              />
              <div className="flex items-center gap-2 text-sm">
                <span className="text-xs text-slate-500">{t('timers.durationLabel')}</span>
                <input
                  type="number"
                  min={1}
                  max={86400}
                  value={timer.durationSeconds}
                  onChange={(e) =>
                    patchTimer(timer.id, (tm) => ({
                      ...tm,
                      durationSeconds: Math.max(1, Number(e.target.value) || 1),
                    }))
                  }
                  className="w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-mono"
                />
                <span className="rounded bg-slate-100 px-2 py-1 font-mono text-xs text-slate-600">
                  {formatTimerSeconds(timer.durationSeconds)}
                </span>
              </div>
              <select
                value={timer.mode}
                onChange={(e) =>
                  patchTimer(timer.id, (tm) => ({
                    ...tm,
                    mode: e.target.value as 'countdown' | 'interval',
                  }))
                }
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
              >
                <option value="countdown">{t('timers.modeCountdown')}</option>
                <option value="interval">{t('timers.modeInterval')}</option>
              </select>
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(timer.autoStart)}
                  onChange={(e) =>
                    patchTimer(timer.id, (tm) => ({ ...tm, autoStart: e.target.checked }))
                  }
                  className="h-4 w-4 accent-emerald-600"
                />
                {t('timers.autoStart')}
              </label>
              <button
                type="button"
                onClick={() =>
                  updateGame((g) => ({
                    ...g,
                    timers: g.timers.filter((tm) => tm.id !== timer.id),
                  }))
                }
                className="ml-auto rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
