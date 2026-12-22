import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Html5Qrcode } from 'html5-qrcode';
import {
  ArrowLeft,
  Backpack,
  BookmarkPlus,
  BookOpen,
  Camera,
  CameraOff,
  Check,
  CheckSquare,
  Clock,
  CloudDownload,
  CloudOff,
  Compass,
  Copy,
  FlaskConical,
  Headphones,
  MapPin,
  MessageSquare,
  Navigation,
  Plus,
  QrCode,
  RotateCcw,
  Save,
  Trash2,
  Trophy,
  User,
  Volume2,
  VolumeX,
  WifiOff,
  Wrench,
  X,
  ZoomIn,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { SaveTransferModal } from '../components/SaveTransferModal';
import { ThemeToggle } from '../components/ThemeToggle';
import { MapCanvas } from '../components/MapCanvas';
import { MinigameView } from '../components/MinigameView';
import { formatTimerSeconds } from '../components/editor/TimersTab';
import {
  bearingDegrees,
  bearingToCompassLabel,
  distanceToZoneMeters,
  formatCoords,
  formatDistance,
  getZoneCenter,
  relocateGameForPlayAnywhere,
} from '../engine/geo';
import { localizeGame } from '../engine/localizeGame';
import {
  isSpeechSupported,
  loadTtsPreference,
  saveTtsPreference,
  speakText,
  stopSpeaking,
} from '../engine/speech';
import { usePageSeo } from '../hooks/usePageSeo';
import {
  addPlayerNote,
  advanceDialog,
  closeDialog,
  completeMinigame,
  consumeAudioQueue,
  deletePlayerNote,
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
import { useI18n } from '../i18n/I18nContext';
import { gameRepository } from '../storage/repository';
import {
  downloadGameForOffline,
  getOfflineGame,
  removeOfflineGame,
  type OfflineDownloadProgress,
  type OfflineGameRecord,
} from '../storage/offlineManager';
import { clearRuntimeState, loadRuntimeState, saveRuntimeState } from '../storage/saveState';
import { decodeSaveState, extractSaveTokenFromHash } from '../storage/saveTransfer';

type PlayerTab = 'map' | 'here' | 'inventory' | 'tasks' | 'qr';

const QR_READER_ID = 'cb-qr-reader';

export function PlayerPage() {
  const { id } = useParams<{ id: string }>();
  const { user, apiMode } = useAuth();
  const { locale, t } = useI18n();
  const [rawGame, setRawGame] = useState<GameDefinition | null>(null);
  const [state, setState] = useState<RuntimeState | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<PlayerTab>('map');

  const [simulateMode, setSimulateMode] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsActive, setGpsActive] = useState(false);
  const [muted, setMuted] = useState(false);

  const [inputText, setInputText] = useState('');
  const [showNotebook, setShowNotebook] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteText, setNoteText] = useState('');
  const [noteSavedToast, setNoteSavedToast] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [pendingTarget, setPendingTarget] = useState<{
    entityId: string;
    entityName: string;
    command: CommandDef;
  } | null>(null);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const prevInsideRef = useRef<string[]>([]);
  const ambientAudioRef = useRef<HTMLAudioElement | null>(null);
  const reportedCompleteRef = useRef<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [qrStatus, setQrStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [copiedCoords, setCopiedCoords] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [offlineRecord, setOfflineRecord] = useState<OfflineGameRecord | null>(null);
  const [showOfflinePanel, setShowOfflinePanel] = useState(false);
  const [offlineBusy, setOfflineBusy] = useState(false);
  const [offlineProgress, setOfflineProgress] = useState<OfflineDownloadProgress | null>(null);
  const [offlineFeedback, setOfflineFeedback] = useState<string | null>(null);
  const [showSaveTransfer, setShowSaveTransfer] = useState(false);
  const [pendingHashRestore, setPendingHashRestore] = useState<RuntimeState | null>(null);
  const [hashRestoreError, setHashRestoreError] = useState<string | null>(null);
  const [transferToast, setTransferToast] = useState<string | null>(null);
  const [readAloud, setReadAloud] = useState<boolean>(() => loadTtsPreference());
  const [lightboxImage, setLightboxImage] = useState<{ url: string; alt: string } | null>(null);
  const ttsSupported = isSpeechSupported();
  const lastSpokenRef = useRef<string>('');

  useEffect(() => {
    if (!lightboxImage) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxImage(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxImage]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const game = useMemo(() => {
    if (!rawGame) return null;
    const loc = localizeGame(rawGame, locale);
    if (loc.meta.playAnywhere && state?.playAnywhereAnchor) {
      return relocateGameForPlayAnywhere(loc, state.playAnywhereAnchor);
    }
    return loc;
  }, [rawGame, locale, state?.playAnywhereAnchor]);

  usePageSeo({
    title: game ? `${game.meta.title} – CacheBuilder` : 'CacheBuilder',
    description: game?.meta.description || t('seo.homeDescription'),
    canonicalPath: game ? `/play/${game.slug || game.id}` : '/play',
    robots: 'index, follow',
  });

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    const betaParam = new URLSearchParams(window.location.search).get('beta') || undefined;
    gameRepository.getPublicGame(id, betaParam).then((loaded) => {
      if (!loaded) {
        setRawGame(null);
        setState(null);
        setLoading(false);
        return;
      }
      const normalized = normalizeGameDefinition(loaded);
      setRawGame(normalized);
      setOfflineRecord(getOfflineGame(normalized.id));
      const saved = loadRuntimeState(normalized.id);
      if (saved) {
        setState(saved);
        if (saved.status === 'finished') {
          reportedCompleteRef.current = saved.gameId;
        }
      } else {
        setState(startGame(localizeGame(normalized, locale)));
        reportedCompleteRef.current = null;
        if (!normalized.betaPreview) {
          void gameRepository.recordPlayEvent(normalized.slug || normalized.id, {
            type: 'start',
          });
        }
      }

      const hashToken = extractSaveTokenFromHash(window.location.hash);
      if (hashToken) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
        if (normalized.meta.allowSaveTransfer !== false) {
          void decodeSaveState(hashToken, normalized.id).then((res) => {
            if (res.ok) {
              setPendingHashRestore(res.state);
            } else {
              setHashRestoreError(
                res.error === 'wrong_game'
                  ? t('player.transfer.errorWrongGame')
                  : t('player.transfer.errorCorrupt')
              );
            }
          });
        }
      }

      setLoading(false);
    });
  }, [id]);

  useEffect(() => {
    if (game && state) {
      saveRuntimeState(game.id, state);
    }
  }, [game, state]);

  useEffect(() => {
    if (!game || !state || state.status === 'finished') return;
    const hasRunning = game.timers.some((tm) => state.timerStates[tm.id]?.running);
    if (!hasRunning) return;
    const timer = window.setInterval(() => {
      setState((prev) => (prev ? tickTimers(game, prev, 1) : prev));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [game, state?.timerStates, state?.status]);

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

  // Anonymen Abschluss einmalig melden (nicht bei Beta-Vorschau)
  useEffect(() => {
    if (!rawGame || !state || state.status !== 'finished' || rawGame.betaPreview) return;
    if (reportedCompleteRef.current === state.gameId) return;
    reportedCompleteRef.current = state.gameId;
    const durationSeconds = Math.max(
      0,
      Math.round((Date.now() - new Date(state.startedAt).getTime()) / 1000)
    );
    void gameRepository.recordPlayEvent(rawGame.slug || rawGame.id, {
      type: 'complete',
      completionCode: state.finishInfo?.completionCode,
      durationSeconds,
    });
  }, [rawGame, state?.status, state?.gameId, state?.startedAt, state?.finishInfo?.completionCode]);

  // Sprachausgabe beim Verlassen stoppen
  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  // Vorlese-Modus (Text-to-Speech)
  useEffect(() => {
    if (!readAloud || muted || !state || !game) {
      stopSpeaking();
      lastSpokenRef.current = '';
      return;
    }

    const msg = state.messageQueue[0];
    if (msg) {
      const key = `msg:${msg.title}:${msg.text}`;
      if (lastSpokenRef.current !== key) {
        lastSpokenRef.current = key;
        speakText(`${msg.title}. ${msg.text}`, locale);
      }
      return;
    }

    if (state.activeDialog) {
      const dlg = game.dialogs.find((d) => d.id === state.activeDialog?.dialogId);
      const node = dlg?.nodes.find((n) => n.id === state.activeDialog?.currentNodeId);
      if (node) {
        const key = `dlg:${node.id}`;
        if (lastSpokenRef.current !== key) {
          lastSpokenRef.current = key;
          speakText(`${node.speaker ? `${node.speaker}: ` : ''}${node.text}`, locale);
        }
      }
      return;
    }

    if (state.status === 'finished' && state.finishInfo) {
      const key = `fin:${state.finishInfo.title}:${state.finishInfo.message}`;
      if (lastSpokenRef.current !== key) {
        lastSpokenRef.current = key;
        speakText(`${state.finishInfo.title}. ${state.finishInfo.message}`, locale);
      }
    }
  }, [readAloud, muted, state?.messageQueue, state?.activeDialog, state?.status, state?.finishInfo, game, locale]);

  useEffect(() => {
    if (!game || !state) return;
    const prev = prevInsideRef.current;
    const newlyEntered = state.insideZoneIds.filter((zid) => !prev.includes(zid));
    prevInsideRef.current = state.insideZoneIds;

    if (!muted) {
      for (const zid of newlyEntered) {
        const zone = game.zones.find((z) => z.id === zid);
        if (zone && zone.vibrateOnEnter !== false) {
          navigator.vibrate?.([90, 50, 90]);
        }
      }
    }

    const ambientZone = game.zones.find(
      (z) => state.insideZoneIds.includes(z.id) && z.ambientAudioMediaId
    );
    const asset = ambientZone?.ambientAudioMediaId
      ? game.media.find((m) => m.id === ambientZone.ambientAudioMediaId && m.kind === 'audio')
      : undefined;

    if (!asset || muted || state.status === 'finished') {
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
    audio.volume = 0.45;
    audio.dataset.src = asset.url;
    ambientAudioRef.current = audio;
    void audio.play().catch(() => {});
  }, [game, state?.insideZoneIds, state?.status, muted]);

  useEffect(() => {
    return () => {
      ambientAudioRef.current?.pause();
      ambientAudioRef.current = null;
    };
  }, []);

  const canAccessOverview = !apiMode || Boolean(user);
  const isOwnerOrAdmin =
    !apiMode ||
    Boolean(
      user && (user.isAdmin || (rawGame?.ownerId !== undefined && rawGame.ownerId === user.id))
    );
  const canSimulate = isOwnerOrAdmin || Boolean(rawGame?.meta.allowPlayerSimulation);
  const canSaveTransfer = rawGame?.meta.allowSaveTransfer !== false;
  const effectiveSimMode = canSimulate && simulateMode;

  useEffect(() => {
    if (!canSimulate && simulateMode) {
      setSimulateMode(false);
    }
  }, [canSimulate, simulateMode]);

  useEffect(() => {
    if (!game || effectiveSimMode) {
      setGpsActive(false);
      return;
    }
    if (!('geolocation' in navigator)) {
      setGpsError(t('player.gpsUnsupported'));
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
        setState((prev) => {
          if (!prev) return prev;
          let nextState = prev;
          let activeGame = game;
          if (rawGame?.meta.playAnywhere && !prev.playAnywhereAnchor) {
            nextState = setPlayAnywhereAnchor(prev, coords);
            activeGame = relocateGameForPlayAnywhere(localizeGame(rawGame, locale), coords);
          }
          return updatePosition(activeGame, nextState, coords);
        });
      },
      (err) => {
        setGpsActive(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError(t('player.gpsDenied'));
        } else {
          setGpsError(t('player.gpsUnavailable'));
        }
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 15000 }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [game, effectiveSimMode, t]);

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
        setQrStatus({ kind: 'ok', text: t('player.qrMatched', { label: res.matchedQr.label }) });
      } else {
        setQrStatus({
          kind: 'err',
          text: t('player.qrUnknown', { code: rawCode.trim() }),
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
      setQrStatus({ kind: 'err', text: t('player.cameraError') });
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
    if (!game || !rawGame) return;
    if (!window.confirm(t('player.restartConfirm'))) return;
    clearRuntimeState(game.id);
    reportedCompleteRef.current = null;
    setState(startGame(localizeGame(rawGame, locale)));
    void gameRepository.recordPlayEvent(rawGame.slug || rawGame.id, { type: 'start' });
    setQrStatus(null);
    setPendingTarget(null);
    setInputText('');
  };

  const handleCopyCompletionCode = async () => {
    const code = state?.finishInfo?.completionCode;
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Clipboard nicht verfügbar
    }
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
        {t('common.gameLoading')}
      </div>
    );
  }

  if (!game || !state) {
    return (
      <div className="min-h-full flex flex-col items-center justify-center bg-slate-50 p-6 text-center">
        <p className="text-base font-semibold text-slate-800">{t('common.gameNotFound')}</p>
        {canAccessOverview && (
          <Link
            to="/"
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white"
          >
            <ArrowLeft className="h-4 w-4" /> {t('common.backToOverview')}
          </Link>
        )}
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

  const currentMinigameId = state.pendingMinigameQueue[0];
  const currentMinigame = currentMinigameId
    ? game.minigames.find((m) => m.id === currentMinigameId) ?? null
    : null;

  const activeDialogDef = state.activeDialog
    ? game.dialogs.find((d) => d.id === state.activeDialog?.dialogId) ?? null
    : null;
  const activeDialogNode =
    activeDialogDef && state.activeDialog
      ? activeDialogDef.nodes.find((n) => n.id === state.activeDialog?.currentNodeId) ?? null
      : null;
  const activeDialogImg = getMediaUrl(activeDialogNode?.mediaId);

  const visibleZones = game.zones.filter((z) => state.zoneStates[z.id]?.visible ?? z.visible);
  const insideZones = game.zones.filter((z) => state.insideZoneIds.includes(z.id));
  const inventoryItems = getInventoryItems(game, state);
  const usableTargets = getUsableTargetItems(game, state);
  const runningTimers = game.timers.filter((tm) => state.timerStates[tm.id]?.running);
  const activeTasks = game.tasks.filter((tk) => (state.taskStates[tk.id] ?? tk.status) === 'active');
  const completedTasks = game.tasks.filter(
    (tk) => (state.taskStates[tk.id] ?? tk.status) === 'completed'
  );
  const failedTasks = game.tasks.filter((tk) => (state.taskStates[tk.id] ?? tk.status) === 'failed');

  return (
    <div className="min-h-full flex flex-col bg-slate-50 pb-20">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-2 px-3 py-2.5">
          <div className="flex items-center gap-2 min-w-0">
            {canAccessOverview ? (
              <Link
                to="/"
                className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 shrink-0"
                title={t('common.backToOverview')}
              >
                <ArrowLeft className="h-5 w-5" />
              </Link>
            ) : (
              <span
                aria-hidden="true"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white"
              >
                <Compass className="h-4 w-4" />
              </span>
            )}
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold text-slate-900">{game.meta.title}</h1>
              <p className="text-[11px] text-slate-500">
                {effectiveSimMode
                  ? t('player.simModeStatus')
                  : gpsActive
                  ? t('player.gpsActive')
                  : t('player.gpsWaiting')}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <LanguageSwitcher compact />
            <ThemeToggle compact />
            {canSimulate && (
              <button
                type="button"
                onClick={() => setSimulateMode((m) => !m)}
                className={`rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                  effectiveSimMode
                    ? 'bg-blue-600 text-white'
                    : 'border border-slate-300 bg-white text-slate-700'
                }`}
              >
                {effectiveSimMode ? t('player.simButtonOn') : t('player.simButtonOff')}
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowOfflinePanel((open) => !open)}
              title={t('player.offline.buttonTooltip')}
              aria-label={t('player.offline.buttonTooltip')}
              className={`relative rounded-lg border p-1.5 transition-colors ${
                offlineRecord
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                  : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-100'
              }`}
            >
              <CloudDownload className="h-4 w-4" />
              {offlineRecord && (
                <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900" />
              )}
            </button>
            {canSaveTransfer && (
              <button
                type="button"
                onClick={() => setShowSaveTransfer(true)}
                title={t('player.transfer.buttonTooltip')}
                aria-label={t('player.transfer.buttonTooltip')}
                className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
              >
                <Save className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowNotebook(true)}
              title={t('player.notebookTitle')}
              className="relative rounded-lg border border-slate-300 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
            >
              <BookOpen className="h-4 w-4" />
              {state.notes.length > 0 && (
                <span className="absolute -top-1.5 -right-1.5 rounded-full bg-amber-500 px-1 text-[9px] font-bold text-white leading-4">
                  {state.notes.length}
                </span>
              )}
            </button>
            {ttsSupported && (
              <button
                type="button"
                onClick={() => {
                  const next = !readAloud;
                  setReadAloud(next);
                  saveTtsPreference(next);
                  if (!next) stopSpeaking();
                }}
                title={readAloud ? t('player.ttsOff') : t('player.ttsOn')}
                aria-label={readAloud ? t('player.ttsOff') : t('player.ttsOn')}
                aria-pressed={readAloud}
                className={`rounded-lg border p-1.5 transition-colors ${
                  readAloud
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                    : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Headphones className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              title={muted ? t('common.unmute') : t('common.mute')}
              className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={handleRestart}
              title={t('player.restartTooltip')}
              className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </div>

        {runningTimers.length > 0 && (
          <div className="border-t border-slate-100 bg-amber-50 px-3 py-1.5">
            <div className="mx-auto flex max-w-2xl flex-wrap gap-2">
              {runningTimers.map((tm) => (
                <div
                  key={tm.id}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white border border-amber-200 px-2.5 py-0.5 text-xs font-semibold text-amber-900 shadow-xs"
                >
                  <Clock className="h-3.5 w-3.5 text-amber-600" />
                  <span>{tm.name}:</span>
                  <span className="font-mono">
                    {formatTimerSeconds(state.timerStates[tm.id]?.remainingSeconds ?? 0)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 p-3 space-y-3">
        {rawGame?.betaPreview && (
          <div className="flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-800">
            <FlaskConical className="h-4 w-4 shrink-0" />
            <span>{t('player.betaBanner')}</span>
          </div>
        )}
        {transferToast && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900">
            {transferToast}
          </div>
        )}

        {hashRestoreError && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
            <span>{hashRestoreError}</span>
            <button
              type="button"
              onClick={() => setHashRestoreError(null)}
              className="rounded p-0.5 text-red-600 hover:bg-red-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {pendingHashRestore && (
          <section className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 space-y-2.5">
            <div className="text-sm font-bold text-emerald-900">
              {t('player.transfer.hashPromptTitle')}
            </div>
            <p className="text-xs text-emerald-800">
              {t('player.transfer.hashPromptText', {
                zones: pendingHashRestore.visitedZoneIds.length,
                tasks: Object.values(pendingHashRestore.taskStates).filter((s) => s === 'completed').length,
                notes: pendingHashRestore.notes.length,
              })}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  if (rawGame) {
                    setState(pendingHashRestore);
                    saveRuntimeState(rawGame.id, pendingHashRestore);
                    if (pendingHashRestore.status === 'finished') {
                      reportedCompleteRef.current = pendingHashRestore.gameId;
                    }
                    setPendingHashRestore(null);
                    setTransferToast(t('player.transfer.restoredToast'));
                    window.setTimeout(() => setTransferToast(null), 3500);
                  }
                }}
                className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                {t('player.transfer.applyBtn')}
              </button>
              <button
                type="button"
                onClick={() => setPendingHashRestore(null)}
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {t('player.transfer.discardBtn')}
              </button>
            </div>
          </section>
        )}

        {!isOnline && (
          <div
            className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium ${
              offlineRecord
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-amber-200 bg-amber-50 text-amber-900'
            }`}
          >
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>
              {offlineRecord
                ? t('player.offline.bannerSaved')
                : t('player.offline.bannerUnsaved')}
            </span>
          </div>
        )}

        {showOfflinePanel && (
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <CloudDownload className="h-4 w-4 text-emerald-600 shrink-0" />
                  <h2 className="text-sm font-bold text-slate-900">
                    {t('player.offline.title')}
                  </h2>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      offlineRecord
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {offlineRecord
                      ? t('player.offline.readyStatus')
                      : t('player.offline.notSavedStatus')}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  {t('player.offline.hint')}
                  {game.meta.playAnywhere ? ` ${t('player.offline.playAnywhereHint')}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowOfflinePanel(false)}
                aria-label={t('common.close')}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {offlineRecord && (
              <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 px-3 py-2 text-xs text-emerald-900">
                {t('player.offline.statsSummary', {
                  date: new Date(offlineRecord.savedAt).toLocaleString(
                    locale === 'en' ? 'en-US' : 'de-DE',
                    { dateStyle: 'short', timeStyle: 'short' }
                  ),
                  media: offlineRecord.mediaCount,
                  tiles: offlineRecord.tileCount,
                })}
              </div>
            )}

            {offlineBusy && offlineProgress && (
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-medium text-slate-600">
                  <span>
                    {t('player.offline.downloading', {
                      phase: offlineProgress.phase,
                    })}
                  </span>
                  <span className="font-mono">
                    {offlineProgress.done}/{offlineProgress.total}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all"
                    style={{
                      width: `${
                        offlineProgress.total > 0
                          ? Math.round((offlineProgress.done / offlineProgress.total) * 100)
                          : 100
                      }%`,
                    }}
                  />
                </div>
              </div>
            )}

            {offlineFeedback && (
              <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700">
                {offlineFeedback}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={offlineBusy || !rawGame}
                onClick={() => {
                  if (!rawGame) return;
                  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
                    setOfflineFeedback(t('player.offline.needOnlineError'));
                    return;
                  }
                  setOfflineBusy(true);
                  setOfflineFeedback(null);
                  void downloadGameForOffline(rawGame, {
                    anchor: state.playAnywhereAnchor ?? null,
                    onProgress: (p) => setOfflineProgress(p),
                  })
                    .then((rec) => {
                      setOfflineRecord(rec);
                      setOfflineFeedback(t('player.offline.savedToast'));
                    })
                    .catch(() => {
                      setOfflineFeedback(t('player.offline.errorToast'));
                    })
                    .finally(() => {
                      setOfflineBusy(false);
                      setOfflineProgress(null);
                    });
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <CloudDownload className="h-3.5 w-3.5" />
                {offlineRecord
                  ? t('player.offline.updateBtn')
                  : t('player.offline.downloadBtn')}
              </button>

              {offlineRecord && (
                <button
                  type="button"
                  disabled={offlineBusy}
                  onClick={() => {
                    void removeOfflineGame(offlineRecord.game.id).then(() => {
                      setOfflineRecord(null);
                      setOfflineFeedback(t('player.offline.removedToast'));
                    });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <CloudOff className="h-3.5 w-3.5" />
                  {t('player.offline.removeBtn')}
                </button>
              )}
            </div>
          </section>
        )}

        {state.status === 'finished' && state.finishInfo && (
          <div className="rounded-2xl border border-emerald-300 bg-gradient-to-br from-emerald-600 to-teal-600 p-5 text-white shadow-md">
            <div className="flex items-center gap-2 text-emerald-100 text-xs font-semibold uppercase tracking-wider">
              <Trophy className="h-4 w-4" /> {t('player.missionComplete')}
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
                      <Check className="h-3.5 w-3.5" /> {t('common.copied')}
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> {t('common.copy')}
                    </>
                  )}
                </button>
              </div>
            )}
            {state.finishInfo.completionCode && (
              <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-black/15 px-3.5 py-2 text-xs backdrop-blur">
                <span>
                  {t('player.completionCodeLabel')}:{' '}
                  <strong className="font-mono text-sm">{state.finishInfo.completionCode}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyCompletionCode()}
                  className="inline-flex items-center gap-1 rounded-lg bg-white/20 px-2 py-1 text-[11px] font-semibold text-white hover:bg-white/30"
                >
                  {copiedCode ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copiedCode ? t('common.copied') : t('common.copy')}
                </button>
              </div>
            )}
          </div>
        )}

        {gpsError && !effectiveSimMode && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
            {gpsError}
          </div>
        )}

        {rawGame?.meta.playAnywhere && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs text-teal-900">
            <span>
              {state.playAnywhereAnchor
                ? t('player.playAnywhereActive')
                : effectiveSimMode
                ? t('player.playAnywhereSimHint')
                : t('player.playAnywhereWaiting')}
            </span>
            {state.playAnywhereAnchor && (
              <button
                type="button"
                onClick={() => setState((prev) => (prev ? setPlayAnywhereAnchor(prev, null) : prev))}
                className="font-semibold underline hover:text-teal-700"
              >
                {t('player.playAnywhereReset')}
              </button>
            )}
          </div>
        )}

        {tab === 'map' && (
          <div className="space-y-3">
            {effectiveSimMode && (
              <div className="rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs text-blue-800">
                {t('player.simMapHint')}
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
                effectiveSimMode
                  ? (pos) =>
                      setState((prev) => {
                        if (!prev) return prev;
                        let nextState = prev;
                        let activeGame = game;
                        if (rawGame?.meta.playAnywhere && !prev.playAnywhereAnchor) {
                          nextState = setPlayAnywhereAnchor(prev, pos);
                          activeGame = relocateGameForPlayAnywhere(
                            localizeGame(rawGame, locale),
                            pos
                          );
                        }
                        return updatePosition(activeGame, nextState, pos);
                      })
                  : undefined
              }
              className={`h-[340px] w-full rounded-2xl border border-slate-200 shadow-sm ${
                effectiveSimMode ? 'cursor-crosshair' : ''
              }`}
            />

            {state.playerPosition && (
              <div className="text-center font-mono text-[11px] text-slate-500">
                {t('player.position')} {formatCoords(state.playerPosition)}
              </div>
            )}

            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Compass className="h-4 w-4 text-emerald-600" />
                {t('player.radarTitle')}
              </div>
              {visibleZones.length === 0 ? (
                <p className="text-xs text-slate-500">{t('player.noVisibleZones')}</p>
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
                        inside ? 'border-emerald-300 bg-emerald-50' : 'border-slate-100 bg-slate-50'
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
                            {t('player.onSite')}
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

        {tab === 'here' && (
          <div className="space-y-3">
            {insideZones.length === 0 ? (
              <section className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 shadow-sm">
                {t('player.notInZone')}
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
                          <User className="h-3.5 w-3.5 text-blue-600" /> {t('player.peopleHere')}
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
                                  <button
                                    type="button"
                                    onClick={() => setLightboxImage({ url: imgUrl, alt: ch.name })}
                                    aria-label={t('player.zoomImage')}
                                    title={t('player.zoomImage')}
                                    className="group relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-blue-200 bg-slate-100 p-0.5 cursor-zoom-in"
                                  >
                                    <img
                                      src={imgUrl}
                                      alt={ch.name}
                                      className="h-full w-full rounded-lg object-contain"
                                    />
                                  </button>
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
                          <Wrench className="h-3.5 w-3.5 text-amber-600" /> {t('player.itemsHere')}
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
                                  <button
                                    type="button"
                                    onClick={() => setLightboxImage({ url: imgUrl, alt: it.name })}
                                    aria-label={t('player.zoomImage')}
                                    title={t('player.zoomImage')}
                                    className="group relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-amber-200 bg-slate-100 p-0.5 cursor-zoom-in"
                                  >
                                    <img
                                      src={imgUrl}
                                      alt={it.name}
                                      className="h-full w-full rounded-lg object-contain"
                                    />
                                  </button>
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

        {tab === 'inventory' && (
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Backpack className="h-4 w-4 text-emerald-600" />
              {t('player.inventoryTitle', { count: inventoryItems.length })}
            </h2>
            {inventoryItems.length === 0 ? (
              <div className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500">
                {t('player.inventoryEmpty')}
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
                        <button
                          type="button"
                          onClick={() => setLightboxImage({ url: imgUrl, alt: it.name })}
                          aria-label={t('player.zoomImage')}
                          title={t('player.zoomImage')}
                          className="group relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-emerald-200 bg-slate-100 p-0.5 cursor-zoom-in"
                        >
                          <img
                            src={imgUrl}
                            alt={it.name}
                            className="h-full w-full rounded-lg object-contain"
                          />
                        </button>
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

        {tab === 'tasks' && (
          <div className="space-y-3">
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2.5">
              <h2 className="text-sm font-bold text-slate-900">
                {t('player.openTasks', { count: activeTasks.length })}
              </h2>
              {activeTasks.length === 0 ? (
                <p className="text-xs text-slate-500">{t('player.noOpenTasks')}</p>
              ) : (
                activeTasks.map((tk) => (
                  <div
                    key={tk.id}
                    className="rounded-xl border border-blue-200 bg-blue-50/60 p-3.5"
                  >
                    <div className="text-sm font-bold text-slate-900">{tk.title}</div>
                    {tk.description && (
                      <p className="mt-1 text-xs text-slate-700">{tk.description}</p>
                    )}
                  </div>
                ))
              )}
            </section>

            {completedTasks.length > 0 && (
              <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2">
                <h2 className="text-sm font-bold text-slate-900">
                  {t('player.completedTasks', { count: completedTasks.length })}
                </h2>
                {completedTasks.map((tk) => (
                  <div
                    key={tk.id}
                    className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800 line-through"
                  >
                    <Check className="h-4 w-4 shrink-0" />
                    {tk.title}
                  </div>
                ))}
              </section>
            )}

            {failedTasks.length > 0 && (
              <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2">
                <h2 className="text-sm font-bold text-red-700">
                  {t('player.failedTasks', { count: failedTasks.length })}
                </h2>
                {failedTasks.map((tk) => (
                  <div key={tk.id} className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
                    {tk.title}
                  </div>
                ))}
              </section>
            )}
          </div>
        )}

        {tab === 'qr' && (
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">{t('player.qrScanTitle')}</h2>
              <button
                type="button"
                onClick={scanning ? () => void stopScanner() : () => void startScanner()}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white ${
                  scanning ? 'bg-red-600 hover:bg-red-700' : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {scanning ? (
                  <>
                    <CameraOff className="h-4 w-4" /> {t('player.cameraStop')}
                  </>
                ) : (
                  <>
                    <Camera className="h-4 w-4" /> {t('player.cameraStart')}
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
                {t('player.manualCodeLabel')}
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder={t('player.manualCodePlaceholder')}
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono uppercase"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  {t('player.check')}
                </button>
              </div>
            </form>
          </section>
        )}
      </main>

      {pendingTarget && (
        <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wide text-emerald-600">
              {pendingTarget.entityName}
            </div>
            <h2 className="text-base font-bold text-slate-900">
              {t('player.useWithTitle', { cmd: pendingTarget.command.label })}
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
                <p className="text-xs text-slate-500">{t('player.noTargetsHere')}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setPendingTarget(null)}
              className="w-full rounded-xl border border-slate-300 py-2 text-sm font-semibold text-slate-700"
            >
              {t('common.cancel')}
            </button>
          </div>
        </div>
      )}

      {!currentMessage && currentMinigame && (
        <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs overflow-y-auto">
          <MinigameView
            minigame={currentMinigame}
            game={game}
            state={state}
            muted={muted}
            simulateMode={effectiveSimMode}
            onMoveSimulatedPosition={(pos) =>
              setState((prev) => (prev ? updatePosition(game, prev, pos) : prev))
            }
            onComplete={(outcome) =>
              setState((prev) =>
                prev ? completeMinigame(game, prev, currentMinigame.id, outcome).state : prev
              )
            }
            onClose={() => setState((prev) => (prev ? dismissCurrentMinigame(prev) : prev))}
          />
        </div>
      )}

      {!currentMessage && !currentMinigame && activeDialogDef && activeDialogNode && (
        <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-5 shadow-xl space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-fuchsia-600">
              <MessageSquare className="h-3.5 w-3.5" />
              {activeDialogNode.speaker || activeDialogDef.name}
            </div>
            {activeDialogImg && (
              <button
                type="button"
                onClick={() =>
                  setLightboxImage({
                    url: activeDialogImg,
                    alt: activeDialogNode.speaker || activeDialogDef.name,
                  })
                }
                aria-label={t('player.zoomImage')}
                className="group relative block w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100 p-1 cursor-zoom-in"
              >
                <img
                  src={activeDialogImg}
                  alt={activeDialogNode.speaker || activeDialogDef.name}
                  className="mx-auto max-h-60 w-full object-contain rounded-lg"
                />
                <span className="pointer-events-none absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full bg-slate-900/70 px-2 py-0.5 text-[10px] font-medium text-white">
                  <ZoomIn className="h-3 w-3" /> {t('player.tapToZoom')}
                </span>
              </button>
            )}
            <p className="text-sm leading-relaxed text-slate-900">{activeDialogNode.text}</p>
            <div className="space-y-2">
              {activeDialogNode.choices.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() =>
                    setState((prev) =>
                      prev ? advanceDialog(game, prev, ch.id).state : prev
                    )
                  }
                  className="w-full rounded-xl bg-fuchsia-600 px-3.5 py-2.5 text-left text-sm font-semibold text-white hover:bg-fuchsia-700"
                >
                  {ch.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setState((prev) => (prev ? closeDialog(prev) : prev))}
              className="w-full rounded-xl border border-slate-200 py-2 text-xs font-medium text-slate-500"
            >
              {t('common.close')}
            </button>
          </div>
        </div>
      )}

      {!currentMessage && !currentMinigame && !activeDialogNode && currentInput && (
        <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-5 shadow-xl space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wide text-violet-600">
              {currentInput.name}
            </div>
            {currentInputImg && (
              <button
                type="button"
                onClick={() => setLightboxImage({ url: currentInputImg, alt: currentInput.name })}
                aria-label={t('player.zoomImage')}
                className="group relative block w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100 p-1 cursor-zoom-in"
              >
                <img
                  src={currentInputImg}
                  alt={currentInput.name}
                  className="mx-auto max-h-60 w-full object-contain rounded-lg"
                />
                <span className="pointer-events-none absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full bg-slate-900/70 px-2 py-0.5 text-[10px] font-medium text-white">
                  <ZoomIn className="h-3 w-3" /> {t('player.tapToZoom')}
                </span>
              </button>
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
                  placeholder={t('player.answerPlaceholder')}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="w-full rounded-xl bg-violet-600 py-2.5 text-sm font-semibold text-white hover:bg-violet-700"
                >
                  {t('player.sendAnswer')}
                </button>
              </form>
            )}
            <button
              type="button"
              onClick={() => setState((prev) => (prev ? dismissCurrentInput(prev) : prev))}
              className="w-full rounded-xl border border-slate-200 py-2 text-xs font-medium text-slate-500"
            >
              {t('common.close')}
            </button>
          </div>
        </div>
      )}

      {currentMessage && (
        <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-5 shadow-xl space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wide text-emerald-600">
              {t('player.messageLabel')}
              {state.messageQueue.length > 1 ? ` (1/${state.messageQueue.length})` : ''}
            </div>
            {currentMessageImg && (
              <button
                type="button"
                onClick={() =>
                  setLightboxImage({ url: currentMessageImg, alt: currentMessage.title })
                }
                aria-label={t('player.zoomImage')}
                className="group relative block w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100 p-1 cursor-zoom-in"
              >
                <img
                  src={currentMessageImg}
                  alt={currentMessage.title}
                  className="mx-auto max-h-64 w-full object-contain rounded-lg"
                />
                <span className="pointer-events-none absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full bg-slate-900/70 px-2 py-0.5 text-[10px] font-medium text-white">
                  <ZoomIn className="h-3 w-3" /> {t('player.tapToZoom')}
                </span>
              </button>
            )}
            <h2 className="text-lg font-bold text-slate-900">{currentMessage.title}</h2>
            <p className="text-sm leading-relaxed text-slate-700">{currentMessage.text}</p>
            <button
              type="button"
              onClick={() => {
                setState((prev) =>
                  prev ? addPlayerNote(prev, currentMessage.title, currentMessage.text) : prev
                );
                setNoteSavedToast(true);
                window.setTimeout(() => setNoteSavedToast(false), 1800);
              }}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100"
            >
              <BookmarkPlus className="h-3.5 w-3.5" />
              {noteSavedToast ? t('player.savedNoteToast') : t('player.saveAsNote')}
            </button>
            <button
              type="button"
              onClick={() => setState((prev) => (prev ? dismissCurrentMessage(prev) : prev))}
              className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              {t('common.continue')}
            </button>
          </div>
        </div>
      )}

      {showNotebook && (
        <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl space-y-3 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <BookOpen className="h-4 w-4 text-amber-600" />
                {t('player.notebookTitle')} ({state.notes.length})
              </h2>
              <button
                type="button"
                onClick={() => setShowNotebook(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {state.notes.length === 0 ? (
                <p className="rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500">
                  {t('player.notebookEmpty')}
                </p>
              ) : (
                state.notes.map((n) => (
                  <div
                    key={n.id}
                    className="flex items-start justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900">{n.title}</div>
                      <p className="mt-0.5 text-slate-700 whitespace-pre-wrap">{n.text}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setState((prev) => (prev ? deletePlayerNote(prev, n.id) : prev))
                      }
                      className="shrink-0 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!noteTitle.trim() && !noteText.trim()) return;
                setState((prev) => (prev ? addPlayerNote(prev, noteTitle, noteText) : prev));
                setNoteTitle('');
                setNoteText('');
              }}
              className="space-y-2 border-t border-slate-100 pt-3"
            >
              <input
                type="text"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder={t('player.noteTitlePlaceholder')}
                className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
              />
              <textarea
                rows={2}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder={t('player.noteTextPlaceholder')}
                className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-600 py-2 text-xs font-semibold text-white hover:bg-amber-700"
              >
                <Plus className="h-3.5 w-3.5" /> {t('player.addNote')}
              </button>
            </form>
          </div>
        </div>
      )}

      {showSaveTransfer && rawGame && canSaveTransfer && (
        <SaveTransferModal
          game={rawGame}
          state={state}
          onRestoreState={(restored) => {
            setState(restored);
            saveRuntimeState(rawGame.id, restored);
            if (restored.status === 'finished') {
              reportedCompleteRef.current = restored.gameId;
            }
            setTransferToast(t('player.transfer.restoredToast'));
            window.setTimeout(() => setTransferToast(null), 3500);
          }}
          onClose={() => setShowSaveTransfer(false)}
        />
      )}

      {lightboxImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightboxImage.alt}
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-[1200] flex flex-col items-center justify-center bg-slate-950/90 p-4 backdrop-blur-xs"
        >
          <button
            type="button"
            onClick={() => setLightboxImage(null)}
            aria-label={t('common.close')}
            className="fixed top-4 right-4 inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={lightboxImage.url}
            alt={lightboxImage.alt}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[82vh] max-w-[94vw] w-auto h-auto rounded-xl bg-white/5 object-contain shadow-2xl"
          />
          {lightboxImage.alt && (
            <div className="mt-3 max-w-md truncate rounded-full bg-black/50 px-3.5 py-1 text-xs font-medium text-white">
              {lightboxImage.alt}
            </div>
          )}
        </div>
      )}

      <nav className="fixed bottom-0 inset-x-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto grid max-w-2xl grid-cols-5">
          {(
            [
              { id: 'map', label: t('player.navMap'), icon: MapPin },
              { id: 'here', label: t('player.navHere'), icon: Compass, badge: insideZones.length },
              {
                id: 'inventory',
                label: t('player.navInventory'),
                icon: Backpack,
                badge: inventoryItems.length,
              },
              {
                id: 'tasks',
                label: t('player.navTasks'),
                icon: CheckSquare,
                badge: activeTasks.length,
              },
              { id: 'qr', label: t('player.navQr'), icon: QrCode },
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
