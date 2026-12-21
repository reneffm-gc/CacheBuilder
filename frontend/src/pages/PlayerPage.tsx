import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Html5Qrcode } from 'html5-qrcode';
import {
  ArrowLeft,
  Backpack,
  Camera,
  CameraOff,
  Check,
  CheckSquare,
  Clock,
  Compass,
  Copy,
  MapPin,
  Navigation,
  QrCode,
  RotateCcw,
  Trophy,
  User,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import { MapCanvas } from '../components/MapCanvas';
import { formatTimerSeconds } from '../components/editor/TimersTab';
import {
  bearingDegrees,
  bearingToCompassLabel,
  distanceToZoneMeters,
  formatCoords,
  formatDistance,
  getZoneCenter,
} from '../engine/geo';
import {
  consumeAudioQueue,
  dismissCurrentInput,
  dismissCurrentMessage,
  executeCommand,
  getInventoryItems,
  getUsableTargetItems,
  getVisibleCharactersInZone,
  getVisibleItemsInZone,
  scanQrCode,
  startGame,
  submitInputAnswer,
  tickTimers,
  updatePosition,
  type RuntimeState,
} from '../engine/runtime';
import {
  normalizeGameDefinition,
  type CommandDef,
  type GameDefinition,
  type LatLng,
} from '../engine/schema';
import { gameRepository } from '../storage/repository';
import { clearRuntimeState, loadRuntimeState, saveRuntimeState } from '../storage/saveState';

type PlayerTab = 'map' | 'here' | 'inventory' | 'tasks' | 'qr';

const QR_READER_ID = 'cb-qr-reader';

export function PlayerPage() {
  const { id } = useParams<{ id: string }>();
  const [game, setGame] = useState<GameDefinition | null>(null);
  const [state, setState] = useState<RuntimeState | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<PlayerTab>('map');

  // GPS vs. Simulation & Audio
  const [simulateMode, setSimulateMode] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsActive, setGpsActive] = useState(false);
  const [muted, setMuted] = useState(false);

  // Dialoge & „Benutzen mit …“
  const [inputText, setInputText] = useState('');
  const [pendingTarget, setPendingTarget] = useState<{
    entityId: string;
    entityName: string;
    command: CommandDef;
  } | null>(null);

  // QR-Scanner
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const [scanning, setScanning] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [qrStatus, setQrStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [copiedCoords, setCopiedCoords] = useState(false);

  // Spiel laden & Auto-Save wiederherstellen
  useEffect(() => {
    if (!id) return;
    setLoading(true);
    gameRepository.getPublicGame(id).then((loaded) => {
      if (!loaded) {
        setGame(null);
        setState(null);
        setLoading(false);
        return;
      }
      const normalized = normalizeGameDefinition(loaded);
      setGame(normalized);
      const saved = loadRuntimeState(normalized.id);
      setState(saved ?? startGame(normalized));
      setLoading(false);
    });
  }, [id]);

  // Auto-Save bei jedem Zustandsschritt
  useEffect(() => {
    if (game && state) {
      saveRuntimeState(game.id, state);
    }
  }, [game, state]);

  // Live-Timer-Tick (1 Sekunde)
  useEffect(() => {
    if (!game || !state || state.status === 'finished') return;
    const hasRunning = game.timers.some((t) => state.timerStates[t.id]?.running);
    if (!hasRunning) return;
    const timer = window.setInterval(() => {
      setState((prev) => (prev ? tickTimers(game, prev, 1) : prev));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [game, state?.timerStates, state?.status]);

  // Audio-Queue abspielen
  useEffect(() => {
    if (!game || !state || state.audioQueue.length === 0) return;
    if (!muted) {
      for (const evt of state.audioQueue) {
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
    setState((prev) => (prev ? consumeAudioQueue(prev) : prev));
  }, [game, state?.audioQueue, muted]);

  // Echtes Browser-GPS (nur wenn nicht im Simulationsmodus)
  useEffect(() => {
    if (!game || simulateMode) {
      setGpsActive(false);
      return;
    }
    if (!('geolocation' in navigator)) {
      setGpsError('Dein Browser unterstützt kein GPS. Nutze den Simulationsmodus zum Testen.');
      return;
    }

    setGpsError(null);
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setGpsActive(true);
        setGpsError(null);
        const coords: LatLng = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setState((prev) => (prev ? updatePosition(game, prev, coords) : prev));
      },
      (err) => {
        setGpsActive(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError('Standort-Zugriff verweigert. Aktiviere GPS oder nutze „GPS simulieren“.');
        } else {
          setGpsError('GPS-Signal derzeit nicht verfügbar.');
        }
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 15000 }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [game, simulateMode]);

  const stopScanner = async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    if (instance) {
      try {
        await instance.stop();
        instance.clear();
      } catch {
        // Scanner war ggf. bereits gestoppt
      }
    }
    setScanning(false);
  };

  useEffect(() => {
    if (tab !== 'qr') {
      void stopScanner();
    }
    return () => {
      void stopScanner();
    };
  }, [tab]);

  const handleQrDecoded = (rawCode: string) => {
    if (!game) return;
    setState((prev) => {
      if (!prev) return prev;
      const res = scanQrCode(game, prev, rawCode);
      if (res.matchedQr) {
        setQrStatus({ kind: 'ok', text: `QR-Code „${res.matchedQr.label}“ erkannt!` });
      } else {
        setQrStatus({
          kind: 'err',
          text: `Code „${rawCode.trim()}“ gehört nicht zu diesem Spiel.`,
        });
      }
      return res.state;
    });
  };

  const startScanner = async () => {
    setQrStatus(null);
    if (scanning) return;
    try {
      const scanner = new Html5Qrcode(QR_READER_ID);
      scannerRef.current = scanner;
      setScanning(true);
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 230, height: 230 } },
        (decodedText) => {
          handleQrDecoded(decodedText);
          void stopScanner();
        },
        () => {
          // Laufende Scan-Frames ohne Code ignorieren
        }
      );
    } catch {
      setScanning(false);
      scannerRef.current = null;
      setQrStatus({
        kind: 'err',
        text: 'Kamera konnte nicht gestartet werden (HTTPS & Berechtigung prüfen). Du kannst den Code unten manuell eingeben.',
      });
    }
  };

  const handleRunCommand = (entityId: string, entityName: string, cmd: CommandDef) => {
    if (!game) return;
    if (cmd.requiresTargetItem) {
      setPendingTarget({ entityId, entityName, command: cmd });
      return;
    }
    setState((prev) => (prev ? executeCommand(game, prev, entityId, cmd.id).state : prev));
  };

  const handleRestart = () => {
    if (!game) return;
    if (!window.confirm('Spielstand wirklich zurücksetzen und neu starten?')) return;
    clearRuntimeState(game.id);
    setState(startGame(game));
    setQrStatus(null);
    setPendingTarget(null);
    setInputText('');
  };

  const handleCopyFinalCoords = async () => {
    const coords = state?.finishInfo?.finalCoordinates;
    if (!coords) return;
    try {
      await navigator.clipboard.writeText(coords);
      setCopiedCoords(true);
      window.setTimeout(() => setCopiedCoords(false), 2000);
    } catch {
      // Clipboard nicht verfügbar
    }
  };

  if (loading) {
    return (
      <div className="min-h-full flex items-center justify-center bg-slate-50 text-sm text-slate-500">
        Spiel wird geladen…
      </div>
    );
  }

  if (!game || !state) {
    return (
      <div className="min-h-full flex flex-col items-center justify-center bg-slate-50 p-6 text-center">
        <p className="text-base font-semibold text-slate-800">Spiel nicht gefunden</p>
        <Link
          to="/"
          className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white"
        >
          <ArrowLeft className="h-4 w-4" /> Zur Übersicht
        </Link>
      </div>
    );
  }

  const getMediaUrl = (mediaId?: string) => {
    if (!mediaId) return undefined;
    const asset = game.media.find((m) => m.id === mediaId && m.kind === 'image');
    return asset?.url;
  };

  const currentMessage = state.messageQueue[0] ?? null;
  const currentMessageImg = getMediaUrl(currentMessage?.mediaId);
  const currentInputId = state.pendingInputQueue[0];
  const currentInput = currentInputId
    ? game.inputs.find((inp) => inp.id === currentInputId) ?? null
    : null;
  const currentInputImg = getMediaUrl(currentInput?.mediaId);

  const visibleZones = game.zones.filter((z) => state.zoneStates[z.id]?.visible ?? z.visible);
  const insideZones = game.zones.filter((z) => state.insideZoneIds.includes(z.id));
  const inventoryItems = getInventoryItems(game, state);
  const usableTargets = getUsableTargetItems(game, state);
  const runningTimers = game.timers.filter((t) => state.timerStates[t.id]?.running);
  const activeTasks = game.tasks.filter((t) => (state.taskStates[t.id] ?? t.status) === 'active');
  const completedTasks = game.tasks.filter(
    (t) => (state.taskStates[t.id] ?? t.status) === 'completed'
  );
  const failedTasks = game.tasks.filter((t) => (state.taskStates[t.id] ?? t.status) === 'failed');

  return (
    <div className="min-h-full flex flex-col bg-slate-50 pb-20">
      {/* Kompakte mobile Kopfzeile */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-2 px-3 py-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <Link
              to="/"
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 shrink-0"
              title="Zur Übersicht"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold text-slate-900">{game.meta.title}</h1>
              <p className="text-[11px] text-slate-500">
                {simulateMode
                  ? 'Testmodus (GPS simuliert)'
                  : gpsActive
                  ? 'GPS aktiv'
                  : 'Warte auf GPS…'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setSimulateMode((m) => !m)}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                simulateMode
                  ? 'bg-blue-600 text-white'
                  : 'border border-slate-300 bg-white text-slate-700'
              }`}
            >
              {simulateMode ? 'Simulation' : 'GPS sim.'}
            </button>
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              title={muted ? 'Ton einschalten' : 'Stummschalten'}
              className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={handleRestart}
              title="Spiel neu starten"
              className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Live-Timer-Leiste */}
        {runningTimers.length > 0 && (
          <div className="border-t border-slate-100 bg-amber-50 px-3 py-1.5">
            <div className="mx-auto flex max-w-2xl flex-wrap gap-2">
              {runningTimers.map((t) => (
                <div
                  key={t.id}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white border border-amber-200 px-2.5 py-0.5 text-xs font-semibold text-amber-900 shadow-xs"
                >
                  <Clock className="h-3.5 w-3.5 text-amber-600" />
                  <span>{t.name}:</span>
                  <span className="font-mono">
                    {formatTimerSeconds(state.timerStates[t.id]?.remainingSeconds ?? 0)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 p-3 space-y-3">
        {/* Abschluss-Banner */}
        {state.status === 'finished' && state.finishInfo && (
          <div className="rounded-2xl border border-emerald-300 bg-gradient-to-br from-emerald-600 to-teal-600 p-5 text-white shadow-md">
            <div className="flex items-center gap-2 text-emerald-100 text-xs font-semibold uppercase tracking-wider">
              <Trophy className="h-4 w-4" /> Mission erfüllt
            </div>
            <h2 className="mt-1 text-xl font-bold">{state.finishInfo.title}</h2>
            <p className="mt-1 text-sm text-emerald-50">{state.finishInfo.message}</p>
            {state.finishInfo.finalCoordinates && (
              <div className="mt-4 flex items-center justify-between gap-2 rounded-xl bg-white/15 px-3.5 py-2.5 backdrop-blur">
                <span className="font-mono text-sm font-bold tracking-wide">
                  {state.finishInfo.finalCoordinates}
                </span>
                <button
                  type="button"
                  onClick={handleCopyFinalCoords}
                  className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-emerald-700"
                >
                  {copiedCoords ? (
                    <>
                      <Check className="h-3.5 w-3.5" /> Kopiert
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> Kopieren
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        )}

        {gpsError && !simulateMode && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
            {gpsError}
          </div>
        )}

        {/* TAB: KARTE & RADAR */}
        {tab === 'map' && (
          <div className="space-y-3">
            {simulateMode && (
              <div className="rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs text-blue-800">
                Tippe auf die Karte, um deine simulierte Position dorthin zu bewegen.
              </div>
            )}
            <MapCanvas
              center={state.playerPosition ?? game.meta.startLocation}
              zoom={16}
              zones={game.zones}
              zoneStates={state.zoneStates}
              playerPosition={state.playerPosition}
              startLocation={game.meta.startLocation}
              onMapClick={
                simulateMode
                  ? (pos) => setState((prev) => (prev ? updatePosition(game, prev, pos) : prev))
                  : undefined
              }
              className={`h-[340px] w-full rounded-2xl border border-slate-200 shadow-sm ${
                simulateMode ? 'cursor-crosshair' : ''
              }`}
            />

            {state.playerPosition && (
              <div className="text-center font-mono text-[11px] text-slate-500">
                Position: {formatCoords(state.playerPosition)}
              </div>
            )}

            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Compass className="h-4 w-4 text-emerald-600" />
                Radar &amp; sichtbare Zonen
              </div>
              {visibleZones.length === 0 ? (
                <p className="text-xs text-slate-500">Aktuell sind keine Zonen sichtbar.</p>
              ) : (
                visibleZones.map((zone) => {
                  const inside = state.insideZoneIds.includes(zone.id);
                  const pos = state.playerPosition;
                  const dist = pos ? distanceToZoneMeters(pos, zone) : null;
                  const deg = pos ? bearingDegrees(pos, getZoneCenter(zone)) : null;
                  const dir = deg !== null ? bearingToCompassLabel(deg) : null;
                  return (
                    <div
                      key={zone.id}
                      className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 ${
                        inside
                          ? 'border-emerald-300 bg-emerald-50'
                          : 'border-slate-100 bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-slate-900">
                          {zone.name}
                        </div>
                        {zone.description && (
                          <div className="truncate text-xs text-slate-500">{zone.description}</div>
                        )}
                      </div>
                      <div className="shrink-0 text-right">
                        {inside ? (
                          <span className="rounded-full bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white">
                            Vor Ort
                          </span>
                        ) : dist !== null && deg !== null && dir ? (
                          <div className="flex items-center gap-1.5 text-sm font-bold text-slate-800">
                            <Navigation
                              className="h-4 w-4 text-emerald-600"
                              style={{ transform: `rotate(${deg}deg)` }}
                            />
                            <span>{formatDistance(dist)}</span>
                            <span className="text-xs font-medium text-slate-500">{dir}</span>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </section>
          </div>
        )}

        {/* TAB: HIER (Zonen, Charaktere & Gegenstände vor Ort) */}
        {tab === 'here' && (
          <div className="space-y-3">
            {insideZones.length === 0 ? (
              <section className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 shadow-sm">
                Du befindest dich derzeit in keiner aktiven Zone. Folge dem Radar auf der Karte!
              </section>
            ) : (
              insideZones.map((zone) => {
                const chars = getVisibleCharactersInZone(game, state, zone.id);
                const items = getVisibleItemsInZone(game, state, zone.id);
                return (
                  <section
                    key={zone.id}
                    className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm space-y-3"
                  >
                    <div>
                      <div className="flex items-center gap-2 text-emerald-800">
                        <MapPin className="h-4 w-4" />
                        <h2 className="text-base font-bold">{zone.name}</h2>
                      </div>
                      {zone.description && (
                        <p className="mt-1 text-sm text-slate-700">{zone.description}</p>
                      )}
                    </div>

                    {chars.length > 0 && (
                      <div className="space-y-2 pt-2 border-t border-slate-100">
                        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                          <User className="h-3.5 w-3.5 text-blue-600" /> Personen hier
                        </h3>
                        {chars.map((ch) => {
                          const imgUrl = getMediaUrl(ch.mediaId);
                          return (
                            <div
                              key={ch.id}
                              className="rounded-xl border border-blue-200 bg-blue-50/50 p-3 space-y-2"
                            >
                              <div className="flex items-start gap-3">
                                {imgUrl && (
                                  <img
                                    src={imgUrl}
                                    alt={ch.name}
                                    className="h-14 w-14 rounded-xl object-cover border border-blue-200 shrink-0"
                                  />
                                )}
                                <div className="min-w-0 flex-1">
                                  <div className="text-sm font-bold text-slate-900">{ch.name}</div>
                                  {ch.description && (
                                    <p className="mt-0.5 text-xs text-slate-700">
                                      {ch.description}
                                    </p>
                                  )}
                                </div>
                              </div>
                              <div className="flex flex-wrap gap-2">
                                {ch.commands
                                  .filter((c) => c.enabled)
                                  .map((cmd) => (
                                    <button
                                      key={cmd.id}
                                      type="button"
                                      onClick={() => handleRunCommand(ch.id, ch.name, cmd)}
                                      className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                                    >
                                      {cmd.label}
                                    </button>
                                  ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {items.length > 0 && (
                      <div className="space-y-2 pt-2 border-t border-slate-100">
                        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                          <Wrench className="h-3.5 w-3.5 text-amber-600" /> Gegenstände hier
                        </h3>
                        {items.map((it) => {
                          const imgUrl = getMediaUrl(it.mediaId);
                          return (
                            <div
                              key={it.id}
                              className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 space-y-2"
                            >
                              <div className="flex items-start gap-3">
                                {imgUrl && (
                                  <img
                                    src={imgUrl}
                                    alt={it.name}
                                    className="h-14 w-14 rounded-xl object-cover border border-amber-200 shrink-0"
                                  />
                                )}
                                <div className="min-w-0 flex-1">
                                  <div className="text-sm font-bold text-slate-900">{it.name}</div>
                                  {it.description && (
                                    <p className="mt-0.5 text-xs text-slate-700">
                                      {it.description}
                                    </p>
                                  )}
                                </div>
                              </div>
                              <div className="flex flex-wrap gap-2">
                                {it.commands
                                  .filter((c) => c.enabled)
                                  .map((cmd) => (
                                    <button
                                      key={cmd.id}
                                      type="button"
                                      onClick={() => handleRunCommand(it.id, it.name, cmd)}
                                      className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                                    >
                                      {cmd.label}
                                    </button>
                                  ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                );
              })
            )}
          </div>
        )}

        {/* TAB: INVENTAR */}
        {tab === 'inventory' && (
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Backpack className="h-4 w-4 text-emerald-600" />
              Dein Inventar ({inventoryItems.length})
            </h2>
            {inventoryItems.length === 0 ? (
              <div className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500">
                Dein Rucksack ist noch leer. Sammle unterwegs Gegenstände ein!
              </div>
            ) : (
              inventoryItems.map((it) => {
                const imgUrl = getMediaUrl(it.mediaId);
                return (
                  <div
                    key={it.id}
                    className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start gap-3">
                      {imgUrl && (
                        <img
                          src={imgUrl}
                          alt={it.name}
                          className="h-14 w-14 rounded-xl object-cover border border-emerald-200 shrink-0"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-slate-900">{it.name}</div>
                        {it.description && (
                          <p className="mt-0.5 text-xs text-slate-700">{it.description}</p>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {it.commands
                        .filter((c) => c.enabled)
                        .map((cmd) => (
                          <button
                            key={cmd.id}
                            type="button"
                            onClick={() => handleRunCommand(it.id, it.name, cmd)}
                            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            {cmd.label}
                          </button>
                        ))}
                    </div>
                  </div>
                );
              })
            )}
          </section>
        )}

        {/* TAB: AUFGABEN */}
        {tab === 'tasks' && (
          <div className="space-y-3">
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2.5">
              <h2 className="text-sm font-bold text-slate-900">
                Offene Aufgaben ({activeTasks.length})
              </h2>
              {activeTasks.length === 0 ? (
                <p className="text-xs text-slate-500">Keine offenen Aufgaben.</p>
              ) : (
                activeTasks.map((t) => (
                  <div
                    key={t.id}
                    className="rounded-xl border border-blue-200 bg-blue-50/60 p-3.5"
                  >
                    <div className="text-sm font-bold text-slate-900">{t.title}</div>
                    {t.description && (
                      <p className="mt-1 text-xs text-slate-700">{t.description}</p>
                    )}
                  </div>
                ))
              )}
            </section>

            {completedTasks.length > 0 && (
              <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2">
                <h2 className="text-sm font-bold text-slate-900">
                  Erledigt ({completedTasks.length})
                </h2>
                {completedTasks.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800 line-through"
                  >
                    <Check className="h-4 w-4 shrink-0" />
                    {t.title}
                  </div>
                ))}
              </section>
            )}

            {failedTasks.length > 0 && (
              <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2">
                <h2 className="text-sm font-bold text-red-700">
                  Fehlgeschlagen ({failedTasks.length})
                </h2>
                {failedTasks.map((t) => (
                  <div key={t.id} className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
                    {t.title}
                  </div>
                ))}
              </section>
            )}
          </div>
        )}

        {/* TAB: QR-SCANNER */}
        {tab === 'qr' && (
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">QR-Code scannen</h2>
              <button
                type="button"
                onClick={scanning ? () => void stopScanner() : () => void startScanner()}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white ${
                  scanning ? 'bg-red-600 hover:bg-red-700' : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {scanning ? (
                  <>
                    <CameraOff className="h-4 w-4" /> Kamera stoppen
                  </>
                ) : (
                  <>
                    <Camera className="h-4 w-4" /> Kamera starten
                  </>
                )}
              </button>
            </div>

            <div
              id={QR_READER_ID}
              className="overflow-hidden rounded-xl bg-slate-900 min-h-[220px] flex items-center justify-center text-xs text-slate-400"
            />

            {qrStatus && (
              <div
                className={`rounded-xl px-3.5 py-2.5 text-sm font-medium ${
                  qrStatus.kind === 'ok'
                    ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border border-red-200 bg-red-50 text-red-700'
                }`}
              >
                {qrStatus.text}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!manualCode.trim()) return;
                handleQrDecoded(manualCode);
                setManualCode('');
              }}
              className="space-y-2 border-t border-slate-100 pt-4"
            >
              <label className="block text-xs font-semibold text-slate-600">
                Code manuell eingeben (Fallback ohne Kamera)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="z. B. EICHE-42"
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono uppercase"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  Prüfen
                </button>
              </div>
            </form>
          </section>
        )}
      </main>

      {/* „Benutzen mit …“-Modal */}
      {pendingTarget && (
        <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wide text-emerald-600">
              {pendingTarget.entityName}
            </div>
            <h2 className="text-base font-bold text-slate-900">
              „{pendingTarget.command.label}“ mit welchem Gegenstand?
            </h2>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {usableTargets
                .filter((it) => it.id !== pendingTarget.entityId)
                .map((target) => (
                  <button
                    key={target.id}
                    type="button"
                    onClick={() => {
                      const pt = pendingTarget;
                      setPendingTarget(null);
                      setState((prev) =>
                        prev
                          ? executeCommand(game, prev, pt.entityId, pt.command.id, target.id).state
                          : prev
                      );
                    }}
                    className="w-full rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-left text-sm font-semibold text-emerald-900 hover:bg-emerald-100"
                  >
                    {target.name}
                  </button>
                ))}
              {usableTargets.filter((it) => it.id !== pendingTarget.entityId).length === 0 && (
                <p className="text-xs text-slate-500">
                  Keine weiteren Gegenstände im Inventar oder an diesem Ort.
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setPendingTarget(null)}
              className="w-full rounded-xl border border-slate-300 py-2 text-sm font-semibold text-slate-700"
            >
              Abbrechen
            </button>
          </div>
        </div>
      )}

      {/* Interaktives Frage-/Eingabe-Modal */}
      {!currentMessage && currentInput && (
        <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wide text-violet-600">
              {currentInput.name}
            </div>
            {currentInputImg && (
              <img
                src={currentInputImg}
                alt={currentInput.name}
                className="w-full max-h-44 object-cover rounded-xl border border-slate-200"
              />
            )}
            <p className="text-sm font-medium leading-relaxed text-slate-900">
              {currentInput.prompt}
            </p>
            {currentInput.inputType === 'choice' ? (
              <div className="space-y-2">
                {currentInput.choices.map((choice, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() =>
                      setState((prev) =>
                        prev ? submitInputAnswer(game, prev, currentInput.id, choice).state : prev
                      )
                    }
                    className="w-full rounded-xl bg-violet-600 py-2.5 text-sm font-semibold text-white hover:bg-violet-700"
                  >
                    {choice}
                  </button>
                ))}
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setState((prev) =>
                    prev ? submitInputAnswer(game, prev, currentInput.id, inputText).state : prev
                  );
                  setInputText('');
                }}
                className="space-y-2"
              >
                <input
                  type="text"
                  autoFocus
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Deine Antwort…"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="w-full rounded-xl bg-violet-600 py-2.5 text-sm font-semibold text-white hover:bg-violet-700"
                >
                  Antwort senden
                </button>
              </form>
            )}
            <button
              type="button"
              onClick={() => setState((prev) => (prev ? dismissCurrentInput(prev) : prev))}
              className="w-full rounded-xl border border-slate-200 py-2 text-xs font-medium text-slate-500"
            >
              Schließen
            </button>
          </div>
        </div>
      )}

      {/* Nachrichten-Modal mit Bild */}
      {currentMessage && (
        <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wide text-emerald-600">
              Nachricht
              {state.messageQueue.length > 1 ? ` (1/${state.messageQueue.length})` : ''}
            </div>
            {currentMessageImg && (
              <img
                src={currentMessageImg}
                alt={currentMessage.title}
                className="w-full max-h-48 object-cover rounded-xl border border-slate-200"
              />
            )}
            <h2 className="text-lg font-bold text-slate-900">{currentMessage.title}</h2>
            <p className="text-sm leading-relaxed text-slate-700">{currentMessage.text}</p>
            <button
              type="button"
              onClick={() => setState((prev) => (prev ? dismissCurrentMessage(prev) : prev))}
              className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              Weiter
            </button>
          </div>
        </div>
      )}

      {/* Feste untere 5-Tab-Leiste */}
      <nav className="fixed bottom-0 inset-x-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto grid max-w-2xl grid-cols-5">
          {(
            [
              { id: 'map', label: 'Karte', icon: MapPin },
              { id: 'here', label: 'Hier', icon: Compass, badge: insideZones.length },
              { id: 'inventory', label: 'Inventar', icon: Backpack, badge: inventoryItems.length },
              { id: 'tasks', label: 'Aufgaben', icon: CheckSquare, badge: activeTasks.length },
              { id: 'qr', label: 'QR-Scan', icon: QrCode },
            ] as Array<{ id: PlayerTab; label: string; icon: typeof MapPin; badge?: number }>
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 py-2.5 text-[11px] font-semibold transition-colors ${
                  active ? 'text-emerald-600' : 'text-slate-500'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="absolute top-1.5 right-[18%] rounded-full bg-emerald-600 px-1.5 text-[10px] font-bold text-white leading-4">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
