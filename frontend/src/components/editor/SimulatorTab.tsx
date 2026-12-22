import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Backpack,
  BookOpen,
  Clock,
  FastForward,
  Gamepad2,
  Languages,
  MapPin,
  MessageSquare,
  QrCode,
  RotateCcw,
  User,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import { MapCanvas } from '../MapCanvas';
import { MinigameView } from '../MinigameView';
import {
  bearingDegrees,
  bearingToCompassLabel,
  distanceToZoneMeters,
  formatCoords,
  formatDistance,
  getZoneCenter,
  relocateGameForPlayAnywhere,
} from '../../engine/geo';
import { localizeGame } from '../../engine/localizeGame';
import {
  advanceDialog,
  closeDialog,
  completeMinigame,
  consumeAudioQueue,
  dismissCurrentInput,
  dismissCurrentMessage,
  dismissCurrentMinigame,
  executeCommand,
  getInventoryItems,
  getUsableTargetItems,
  getVisibleCharactersInZone,
  getVisibleItemsInZone,
  scanQrCode,
  setPlayAnywhereAnchor,
  setSimulatedClock,
  startGame,
  submitInputAnswer,
  tickTimers,
  updatePosition,
  type RuntimeState,
} from '../../engine/runtime';
import type { CommandDef, GameDefinition, TaskStatus } from '../../engine/schema';
import { useI18n } from '../../i18n/I18nContext';
import { formatTimerSeconds } from './TimersTab';

interface SimulatorTabProps {
  game: GameDefinition;
}

export function SimulatorTab({ game: rawGame }: SimulatorTabProps) {
  const { t } = useI18n();
  const [previewLang, setPreviewLang] = useState<'orig' | 'de' | 'en'>('orig');
  const [simTime, setSimTime] = useState('');
  const [simDay, setSimDay] = useState<string>('');
  const [simState, setSimState] = useState<RuntimeState>(() => startGame(rawGame));
  const [qrFeedback, setQrFeedback] = useState<string | null>(null);
  const [inputText, setInputText] = useState('');
  const [muted, setMuted] = useState(false);
  const [pendingTarget, setPendingTarget] = useState<{
    entityId: string;
    entityName: string;
    command: CommandDef;
  } | null>(null);
  const prevInsideRef = useRef<string[]>([]);
  const ambientAudioRef = useRef<HTMLAudioElement | null>(null);

  const game = useMemo(() => {
    const loc = previewLang === 'orig' ? rawGame : localizeGame(rawGame, previewLang);
    if (loc.meta.playAnywhere && simState.playAnywhereAnchor) {
      return relocateGameForPlayAnywhere(loc, simState.playAnywhereAnchor);
    }
    return loc;
  }, [rawGame, previewLang, simState.playAnywhereAnchor]);

  const applyClock = (nextTime: string, nextDay: string) => {
    setSimTime(nextTime);
    setSimDay(nextDay);
    if (!nextTime && !nextDay) {
      setSimState((s) => setSimulatedClock(s, null));
      return;
    }
    const base = new Date();
    if (nextDay !== '') {
      const targetDay = Number(nextDay);
      const diff = (targetDay - base.getDay() + 7) % 7;
      base.setDate(base.getDate() + diff);
    }
    if (nextTime && /^\d{2}:\d{2}$/.test(nextTime)) {
      const [h, m] = nextTime.split(':').map(Number);
      base.setHours(h, m, 0, 0);
    }
    setSimState((s) => setSimulatedClock(s, base.toISOString()));
  };

  // Zonen-Vibration & Ambient-Audio
  useEffect(() => {
    const prev = prevInsideRef.current;
    const newlyEntered = simState.insideZoneIds.filter((id) => !prev.includes(id));
    prevInsideRef.current = simState.insideZoneIds;

    if (!muted) {
      for (const zid of newlyEntered) {
        const zone = game.zones.find((z) => z.id === zid);
        if (zone && zone.vibrateOnEnter !== false) {
          navigator.vibrate?.([80, 40, 80]);
        }
      }
    }

    const activeAmbient = game.zones.find(
      (z) => simState.insideZoneIds.includes(z.id) && z.ambientAudioMediaId
    );
    const asset = activeAmbient?.ambientAudioMediaId
      ? game.media.find((m) => m.id === activeAmbient.ambientAudioMediaId && m.kind === 'audio')
      : undefined;

    if (!asset || muted || simState.status === 'finished') {
      ambientAudioRef.current?.pause();
      ambientAudioRef.current = null;
      return;
    }

    if (ambientAudioRef.current?.dataset.src === asset.url) {
      void ambientAudioRef.current.play().catch(() => {});
      return;
    }

    ambientAudioRef.current?.pause();
    const audio = new Audio(asset.url);
    audio.loop = true;
    audio.volume = 0.4;
    audio.dataset.src = asset.url;
    ambientAudioRef.current = audio;
    void audio.play().catch(() => {});
  }, [simState.insideZoneIds, simState.status, game.zones, game.media, muted]);

  useEffect(() => {
    return () => {
      ambientAudioRef.current?.pause();
      ambientAudioRef.current = null;
    };
  }, []);

  const taskStatusLabels: Record<TaskStatus, string> = {
    inactive: t('taskStatus.inactive'),
    active: t('taskStatus.active'),
    completed: t('taskStatus.completed'),
    failed: t('taskStatus.failed'),
  };

  useEffect(() => {
    const hasRunningTimer = game.timers.some((tm) => simState.timerStates[tm.id]?.running);
    if (!hasRunningTimer || simState.status === 'finished') {
      return;
    }
    const interval = window.setInterval(() => {
      setSimState((s) => tickTimers(game, s, 1));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [game, simState.timerStates, simState.status]);

  useEffect(() => {
    if (simState.audioQueue.length === 0) return;
    if (!muted) {
      for (const evt of simState.audioQueue) {
        const asset = game.media.find((m) => m.id === evt.mediaId);
        if (asset && asset.kind === 'audio') {
          try {
            const audio = new Audio(asset.url);
            void audio.play().catch(() => {
              // Autoplay-Sperre ignorieren
            });
          } catch {
            // ignorieren
          }
        }
      }
    }
    setSimState((s) => consumeAudioQueue(s));
  }, [simState.audioQueue, game.media, muted]);

  const handleRestart = () => {
    setSimState(startGame(game));
    setQrFeedback(null);
    setPendingTarget(null);
    setInputText('');
  };

  const handleRunCommand = (entityId: string, entityName: string, cmd: CommandDef) => {
    if (cmd.requiresTargetItem) {
      setPendingTarget({ entityId, entityName, command: cmd });
      return;
    }
    setSimState((s) => executeCommand(game, s, entityId, cmd.id).state);
  };

  const currentMessage = simState.messageQueue[0] ?? null;
  const currentMessageMedia = currentMessage?.mediaId
    ? game.media.find((m) => m.id === currentMessage.mediaId)
    : undefined;

  const currentInputId = simState.pendingInputQueue[0];
  const currentInput = currentInputId
    ? game.inputs.find((inp) => inp.id === currentInputId) ?? null
    : null;
  const currentInputMedia = currentInput?.mediaId
    ? game.media.find((m) => m.id === currentInput.mediaId)
    : undefined;

  const currentMinigameId = simState.pendingMinigameQueue[0];
  const currentMinigame = currentMinigameId
    ? game.minigames.find((m) => m.id === currentMinigameId) ?? null
    : null;

  const activeDialogDef = simState.activeDialog
    ? game.dialogs.find((d) => d.id === simState.activeDialog?.dialogId) ?? null
    : null;
  const activeDialogNode =
    activeDialogDef && simState.activeDialog
      ? activeDialogDef.nodes.find((n) => n.id === simState.activeDialog?.currentNodeId) ?? null
      : null;
  const activeDialogMedia = activeDialogNode?.mediaId
    ? game.media.find((m) => m.id === activeDialogNode.mediaId && m.kind === 'image')
    : undefined;

  const inventoryItems = getInventoryItems(game, simState);
  const usableTargets = getUsableTargetItems(game, simState);
  const runningTimers = game.timers.filter((tm) => simState.timerStates[tm.id]?.running);

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className="space-y-3 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-900">
          <span>
            <strong>{t('sim.bannerTitle')}</strong> {t('sim.bannerHint')}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              title={muted ? t('common.unmute') : t('common.mute')}
              className="rounded-lg bg-white p-1.5 text-blue-700 border border-blue-200 hover:bg-blue-100"
            >
              {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={handleRestart}
              className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-blue-700 border border-blue-200 hover:bg-blue-100"
            >
              <RotateCcw className="h-3.5 w-3.5" /> {t('common.restart')}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs">
          <span className="inline-flex items-center gap-1 font-semibold text-slate-600">
            <Languages className="h-3.5 w-3.5 text-emerald-600" />
            {t('sim.previewLang')}:
          </span>
          <select
            value={previewLang}
            onChange={(e) => setPreviewLang(e.target.value as 'orig' | 'de' | 'en')}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs"
          >
            <option value="orig">Original</option>
            <option value="de">DE</option>
            <option value="en">EN</option>
          </select>

          <span className="ml-2 inline-flex items-center gap-1 font-semibold text-slate-600">
            <Clock className="h-3.5 w-3.5 text-amber-600" />
            {t('sim.simClock')}:
          </span>
          <input
            type="time"
            value={simTime}
            onChange={(e) => applyClock(e.target.value, simDay)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs"
          />
          <select
            value={simDay}
            onChange={(e) => applyClock(simTime, e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs"
          >
            <option value="">{t('sim.realDay')}</option>
            <option value="1">Mo</option>
            <option value="2">Di</option>
            <option value="3">Mi</option>
            <option value="4">Do</option>
            <option value="5">Fr</option>
            <option value="6">Sa</option>
            <option value="0">So</option>
          </select>
          {(simTime || simDay) && (
            <button
              type="button"
              onClick={() => applyClock('', '')}
              className="text-[11px] text-slate-500 hover:text-slate-800 underline"
            >
              Reset
            </button>
          )}
          {game.meta.playAnywhere && (
            <button
              type="button"
              onClick={() =>
                setSimState((s) =>
                  setPlayAnywhereAnchor(
                    s,
                    s.playerPosition ?? {
                      lat: rawGame.meta.startLocation.lat + 0.002,
                      lng: rawGame.meta.startLocation.lng + 0.002,
                    }
                  )
                )
              }
              className="ml-auto inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
            >
              <MapPin className="h-3 w-3" />
              {simState.playAnywhereAnchor
                ? t('sim.playAnywhereReset')
                : t('sim.playAnywhereAnchor')}
            </button>
          )}
        </div>

        <MapCanvas
          center={simState.playerPosition ?? game.meta.startLocation}
          zoom={16}
          zones={game.zones}
          zoneStates={simState.zoneStates}
          playerPosition={simState.playerPosition}
          startLocation={game.meta.startLocation}
          onMapClick={(pos) => setSimState((s) => updatePosition(game, s, pos))}
          className="h-[520px] w-full rounded-2xl border border-slate-200 shadow-sm cursor-crosshair"
        />

        {simState.playerPosition && (
          <div className="text-xs text-slate-500 font-mono">
            {t('sim.currentPos')} {formatCoords(simState.playerPosition)}
          </div>
        )}
      </div>

      <div className="space-y-4 lg:col-span-5">
        {simState.status === 'finished' && simState.finishInfo && (
          <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-emerald-900 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
              {t('sim.finishedTitle')}
            </p>
            <h3 className="mt-1 text-lg font-bold">{simState.finishInfo.title}</h3>
            <p className="mt-1 text-sm">{simState.finishInfo.message}</p>
            {simState.finishInfo.finalCoordinates && (
              <div className="mt-3 rounded-lg bg-white px-3 py-2 font-mono text-sm font-bold text-emerald-800 border border-emerald-200">
                {simState.finishInfo.finalCoordinates}
              </div>
            )}
            {simState.finishInfo.completionCode && (
              <div className="mt-2 rounded-lg bg-emerald-100/80 px-3 py-1.5 font-mono text-xs font-bold text-emerald-900">
                {t('player.completionCodeLabel')}: {simState.finishInfo.completionCode}
              </div>
            )}
          </div>
        )}

        {currentMessage && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 shadow-sm space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wide text-amber-700">
              {t('sim.messageTitle', { count: simState.messageQueue.length })}
            </div>
            {currentMessageMedia && currentMessageMedia.kind === 'image' && (
              <img
                src={currentMessageMedia.url}
                alt={currentMessageMedia.label}
                className="w-full max-h-56 object-contain rounded-xl border border-amber-200 bg-slate-100 p-1"
              />
            )}
            <h3 className="text-base font-bold text-slate-900">{currentMessage.title}</h3>
            <p className="text-sm text-slate-700">{currentMessage.text}</p>
            <button
              type="button"
              onClick={() => setSimState((s) => dismissCurrentMessage(s))}
              className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
            >
              {t('common.understood')}
            </button>
          </div>
        )}

        {currentInput && (
          <div className="rounded-2xl border border-violet-300 bg-violet-50 p-4 shadow-sm space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wide text-violet-700">
              {t('sim.dialogLabel', { name: currentInput.name })}
            </div>
            {currentInputMedia && currentInputMedia.kind === 'image' && (
              <img
                src={currentInputMedia.url}
                alt={currentInputMedia.label}
                className="w-full max-h-52 object-contain rounded-xl border border-violet-200 bg-slate-100 p-1"
              />
            )}
            <p className="text-sm font-medium text-slate-900">{currentInput.prompt}</p>
            {currentInput.inputType === 'choice' ? (
              <div className="flex flex-wrap gap-2">
                {currentInput.choices.map((ch, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() =>
                      setSimState((s) => submitInputAnswer(game, s, currentInput.id, ch).state)
                    }
                    className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-700"
                  >
                    {ch}
                  </button>
                ))}
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setSimState((s) => submitInputAnswer(game, s, currentInput.id, inputText).state);
                  setInputText('');
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder={t('sim.answerPlaceholder')}
                  className="flex-1 rounded-lg border border-violet-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  {t('sim.send')}
                </button>
              </form>
            )}
            <button
              type="button"
              onClick={() => setSimState((s) => dismissCurrentInput(s))}
              className="text-xs text-violet-700 hover:underline"
            >
              {t('common.close')}
            </button>
          </div>
        )}

        {currentMinigame && (
          <MinigameView
            minigame={currentMinigame}
            game={game}
            state={simState}
            muted={muted}
            inline
            simulateMode
            onMoveSimulatedPosition={(pos) => setSimState((s) => updatePosition(game, s, pos))}
            onComplete={(outcome) =>
              setSimState((s) => completeMinigame(game, s, currentMinigame.id, outcome).state)
            }
            onClose={() => setSimState((s) => dismissCurrentMinigame(s))}
          />
        )}

        {activeDialogDef && activeDialogNode && (
          <div className="rounded-2xl border border-fuchsia-300 bg-fuchsia-50 p-4 shadow-sm space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-fuchsia-700">
              <MessageSquare className="h-3.5 w-3.5" />
              {activeDialogNode.speaker || activeDialogDef.name}
            </div>
            {activeDialogMedia && (
              <img
                src={activeDialogMedia.url}
                alt={activeDialogMedia.label}
                className="w-full max-h-52 object-contain rounded-xl border border-fuchsia-200 bg-slate-100 p-1"
              />
            )}
            <p className="text-sm text-slate-900">{activeDialogNode.text}</p>
            <div className="flex flex-col gap-1.5">
              {activeDialogNode.choices.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() =>
                    setSimState((s) => advanceDialog(game, s, ch.id).state)
                  }
                  className="rounded-lg bg-fuchsia-600 px-3 py-1.5 text-left text-xs font-semibold text-white hover:bg-fuchsia-700"
                >
                  {ch.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setSimState((s) => closeDialog(s))}
              className="text-xs text-fuchsia-700 hover:underline"
            >
              {t('common.close')}
            </button>
          </div>
        )}

        {simState.notes.length > 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <BookOpen className="h-4 w-4 text-amber-600" />
              {t('player.notebookTitle')} ({simState.notes.length})
            </h3>
            <div className="space-y-1.5">
              {simState.notes.map((n) => (
                <div key={n.id} className="rounded-lg bg-amber-50 border border-amber-100 px-2.5 py-1.5 text-xs">
                  <div className="font-bold text-slate-900">{n.title}</div>
                  <div className="text-slate-700">{n.text}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {pendingTarget && (
          <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 shadow-sm space-y-2">
            <div className="text-xs font-bold text-emerald-800">
              {t('sim.useWithPrompt', {
                entity: pendingTarget.entityName,
                cmd: pendingTarget.command.label,
              })}
            </div>
            <div className="flex flex-wrap gap-2">
              {usableTargets
                .filter((it) => it.id !== pendingTarget.entityId)
                .map((target) => (
                  <button
                    key={target.id}
                    type="button"
                    onClick={() => {
                      const pt = pendingTarget;
                      setPendingTarget(null);
                      setSimState(
                        (s) => executeCommand(game, s, pt.entityId, pt.command.id, target.id).state
                      );
                    }}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    {target.name}
                  </button>
                ))}
              {usableTargets.filter((it) => it.id !== pendingTarget.entityId).length === 0 && (
                <span className="text-xs text-slate-600">{t('sim.noTargets')}</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setPendingTarget(null)}
              className="text-xs text-slate-600 hover:underline"
            >
              {t('common.cancel')}
            </button>
          </div>
        )}

        {game.timers.length > 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <Clock className="h-4 w-4 text-emerald-600" /> {t('common.timer')}
              </h3>
              {runningTimers.length > 0 && (
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => setSimState((s) => tickTimers(game, s, 10))}
                    className="inline-flex items-center gap-0.5 rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-200"
                  >
                    <FastForward className="h-3 w-3" /> +10s
                  </button>
                  <button
                    type="button"
                    onClick={() => setSimState((s) => tickTimers(game, s, 60))}
                    className="inline-flex items-center gap-0.5 rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-200"
                  >
                    <FastForward className="h-3 w-3" /> +60s
                  </button>
                </div>
              )}
            </div>
            {game.timers.map((tm) => {
              const st = simState.timerStates[tm.id];
              return (
                <div
                  key={tm.id}
                  className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 text-xs"
                >
                  <span className="font-medium text-slate-800">{tm.name}</span>
                  <span
                    className={`font-mono font-bold ${
                      st?.running ? 'text-emerald-700' : 'text-slate-400'
                    }`}
                  >
                    {formatTimerSeconds(st?.remainingSeconds ?? tm.durationSeconds)}
                    {st?.running ? t('timers.runningSuffix') : ''}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2.5">
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <User className="h-4 w-4 text-blue-600" /> {t('sim.hereTitle')}
          </h3>
          {simState.insideZoneIds.length === 0 ? (
            <p className="text-xs text-slate-500">{t('sim.clickActiveZone')}</p>
          ) : (
            simState.insideZoneIds.map((zoneId) => {
              const zone = game.zones.find((z) => z.id === zoneId);
              const chars = getVisibleCharactersInZone(game, simState, zoneId);
              const items = getVisibleItemsInZone(game, simState, zoneId);
              if (chars.length === 0 && items.length === 0) {
                return (
                  <p key={zoneId} className="text-xs text-slate-500">
                    {t('sim.zoneEmpty', { name: zone?.name ?? '' })}
                  </p>
                );
              }
              return (
                <div key={zoneId} className="space-y-2">
                  {chars.map((ch) => (
                    <div
                      key={ch.id}
                      className="rounded-lg bg-blue-50/60 border border-blue-100 p-2.5 space-y-1.5"
                    >
                      <div className="text-xs font-bold text-slate-900">{ch.name}</div>
                      <div className="flex flex-wrap gap-1.5">
                        {ch.commands
                          .filter((c) => c.enabled)
                          .map((cmd) => (
                            <button
                              key={cmd.id}
                              type="button"
                              onClick={() => handleRunCommand(ch.id, ch.name, cmd)}
                              className="rounded-md bg-blue-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-blue-700"
                            >
                              {cmd.label}
                            </button>
                          ))}
                      </div>
                    </div>
                  ))}
                  {items.map((it) => (
                    <div
                      key={it.id}
                      className="rounded-lg bg-amber-50/60 border border-amber-100 p-2.5 space-y-1.5"
                    >
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                        <Wrench className="h-3.5 w-3.5 text-amber-600" />
                        {it.name}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {it.commands
                          .filter((c) => c.enabled)
                          .map((cmd) => (
                            <button
                              key={cmd.id}
                              type="button"
                              onClick={() => handleRunCommand(it.id, it.name, cmd)}
                              className="rounded-md bg-amber-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-amber-700"
                            >
                              {cmd.label}
                            </button>
                          ))}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2">
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <Backpack className="h-4 w-4 text-emerald-600" />{' '}
            {t('sim.inventoryTitle', { count: inventoryItems.length })}
          </h3>
          {inventoryItems.length === 0 ? (
            <p className="text-xs text-slate-500">{t('sim.inventoryEmpty')}</p>
          ) : (
            inventoryItems.map((it) => (
              <div
                key={it.id}
                className="rounded-lg bg-slate-50 border border-slate-200 p-2.5 space-y-1.5"
              >
                <div className="text-xs font-bold text-slate-900">{it.name}</div>
                <div className="flex flex-wrap gap-1.5">
                  {it.commands
                    .filter((c) => c.enabled)
                    .map((cmd) => (
                      <button
                        key={cmd.id}
                        type="button"
                        onClick={() => handleRunCommand(it.id, it.name, cmd)}
                        className="rounded-md bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                      >
                        {cmd.label}
                      </button>
                    ))}
                </div>
              </div>
            ))
          )}
        </div>

        {game.minigames.length > 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <Gamepad2 className="h-4 w-4 text-indigo-600" /> {t('sim.minigameQuickTest')}
            </h3>
            <div className="flex flex-wrap gap-2">
              {game.minigames.map((mg) => {
                const solved = simState.solvedMinigameIds.includes(mg.id);
                return (
                  <button
                    key={mg.id}
                    type="button"
                    onClick={() =>
                      setSimState((s) => ({
                        ...s,
                        pendingMinigameQueue:
                          s.pendingMinigameQueue[0] === mg.id
                            ? s.pendingMinigameQueue
                            : [mg.id, ...s.pendingMinigameQueue],
                      }))
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                      solved
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                        : 'border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
                    }`}
                  >
                    <Gamepad2 className="h-3.5 w-3.5" />
                    {mg.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2">
          <h3 className="text-sm font-bold text-slate-900">{t('sim.qrTitle')}</h3>
          {game.qrCodes.length === 0 ? (
            <p className="text-xs text-slate-500">{t('sim.qrEmpty')}</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {game.qrCodes.map((qr) => (
                <button
                  key={qr.id}
                  type="button"
                  onClick={() => {
                    setSimState((s) => {
                      const result = scanQrCode(game, s, qr.code);
                      setQrFeedback(
                        result.matchedQr
                          ? t('sim.qrMatched', {
                              label: result.matchedQr.label,
                              count: result.rulesTriggered,
                            })
                          : t('sim.qrNotMatched')
                      );
                      return result.state;
                    });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-emerald-50 hover:border-emerald-300"
                >
                  <QrCode className="h-3.5 w-3.5 text-emerald-600" />
                  {qr.label} ({qr.code})
                </button>
              ))}
            </div>
          )}
          {qrFeedback && <p className="text-xs text-emerald-700">{qrFeedback}</p>}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2">
          <h3 className="text-sm font-bold text-slate-900">{t('sim.visibleZones')}</h3>
          {game.zones
            .filter((z) => simState.zoneStates[z.id]?.visible ?? z.visible)
            .map((zone) => {
              const inside = simState.insideZoneIds.includes(zone.id);
              const pos = simState.playerPosition;
              const dist = pos ? distanceToZoneMeters(pos, zone) : null;
              const dir = pos
                ? bearingToCompassLabel(bearingDegrees(pos, getZoneCenter(zone)))
                : null;
              return (
                <div
                  key={zone.id}
                  className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 text-xs"
                >
                  <span className="font-medium text-slate-800">{zone.name}</span>
                  <span className={inside ? 'font-bold text-emerald-600' : 'text-slate-600'}>
                    {inside
                      ? t('sim.inside')
                      : dist !== null && dir
                      ? `${formatDistance(dist)} · ${dir}`
                      : '—'}
                  </span>
                </div>
              );
            })}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2">
          <h3 className="text-sm font-bold text-slate-900">{t('sim.tasksTitle')}</h3>
          {game.tasks.length === 0 ? (
            <p className="text-xs text-slate-500">{t('sim.tasksEmpty')}</p>
          ) : (
            game.tasks.map((task) => {
              const st = simState.taskStates[task.id] ?? task.status;
              return (
                <div
                  key={task.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-1.5 text-xs"
                >
                  <span
                    className={
                      st === 'completed'
                        ? 'line-through text-slate-500'
                        : 'font-medium text-slate-800'
                    }
                  >
                    {task.title}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      st === 'completed'
                        ? 'bg-emerald-100 text-emerald-700'
                        : st === 'active'
                        ? 'bg-blue-100 text-blue-700'
                        : st === 'failed'
                        ? 'bg-red-100 text-red-700'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {taskStatusLabels[st]}
                  </span>
                </div>
              );
            })
          )}
        </div>

        {game.variables.length > 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-1.5">
            <h3 className="text-sm font-bold text-slate-900">{t('sim.varsTitle')}</h3>
            {game.variables.map((v) => (
              <div
                key={v.id}
                className="flex items-center justify-between text-xs font-mono bg-slate-50 px-2.5 py-1 rounded"
              >
                <span className="text-slate-600">{v.name}</span>
                <span className="font-bold text-slate-900">{String(simState.variables[v.id])}</span>
              </div>
            ))}
          </div>
        )}

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-1.5">
          <h3 className="text-sm font-bold text-slate-900">{t('sim.logTitle')}</h3>
          <div className="max-h-40 overflow-y-auto space-y-1 text-[11px] font-mono text-slate-600">
            {[...simState.eventLog].reverse().map((entry) => (
              <div key={entry.id} className="border-b border-slate-100 pb-1">
                {entry.text}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
