import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  Crosshair,
  Disc,
  Flashlight,
  HelpCircle,
  Lock,
  Play,
  Radar,
  Radio,
  RotateCcw,
  RotateCw,
  Smartphone,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { MapCanvas } from './MapCanvas';
import {
  distanceToZoneMeters,
  formatDistance,
  getZoneCenter,
  haversineDistanceMeters,
} from '../engine/geo';
import {
  MORSE_TABLE,
  morseToTimeline,
  morseToVibrationPattern,
} from '../engine/morse';
import {
  caesarShift,
  computeRadioSignalStrength,
  scrambleTransmissionText,
} from '../engine/radioCipher';
import type { RuntimeState } from '../engine/runtime';
import type {
  CipherMinigameConfig,
  CompassMinigameConfig,
  GameDefinition,
  HotColdMinigameConfig,
  HotspotMinigameConfig,
  LatLng,
  LockMinigameConfig,
  MinigameDef,
  MorseMinigameConfig,
  RadioMinigameConfig,
  ShakeMinigameConfig,
  UvLightMinigameConfig,
} from '../engine/schema';
import { useI18n } from '../i18n/I18nContext';

export interface MinigameViewProps {
  minigame: MinigameDef;
  game: GameDefinition;
  state: RuntimeState;
  muted?: boolean;
  inline?: boolean;
  simulateMode?: boolean;
  onMoveSimulatedPosition?: (pos: LatLng) => void;
  onComplete: (outcome: 'solved' | 'failed') => void;
  onClose: () => void;
}

export function MinigameView({
  minigame,
  game,
  state,
  muted = false,
  inline = false,
  simulateMode = false,
  onMoveSimulatedPosition,
  onComplete,
  onClose,
}: MinigameViewProps) {
  const { t } = useI18n();
  const cfg = minigame.config;

  const icon =
    cfg.type === 'lock' ? (
      <Lock className="h-4 w-4 text-amber-600" />
    ) : cfg.type === 'hotCold' ? (
      <Radar className="h-4 w-4 text-rose-600" />
    ) : cfg.type === 'uvLight' ? (
      <Flashlight className="h-4 w-4 text-violet-600" />
    ) : cfg.type === 'hotspot' ? (
      <Crosshair className="h-4 w-4 text-emerald-600" />
    ) : cfg.type === 'compass' ? (
      <Compass className="h-4 w-4 text-teal-600" />
    ) : cfg.type === 'shake' ? (
      <Smartphone className="h-4 w-4 text-orange-600" />
    ) : cfg.type === 'cipher' ? (
      <Disc className="h-4 w-4 text-violet-600" />
    ) : (
      <Radio className="h-4 w-4 text-sky-600" />
    );

  return (
    <div
      className={`rounded-2xl bg-white ${
        inline
          ? 'border border-indigo-200 bg-indigo-50/20 p-4 shadow-sm'
          : 'w-full max-w-md p-5 shadow-xl'
      } space-y-3`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-indigo-600">
            {icon}
            <span>{t('minigame.badge')}</span>
          </div>
          <h2 className="mt-0.5 text-base font-bold text-slate-900">{minigame.name}</h2>
        </div>
        <button
          type="button"
          onClick={() => onComplete('failed')}
          title={t('common.cancel')}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {minigame.prompt && (
        <p className="text-sm leading-relaxed text-slate-700">{minigame.prompt}</p>
      )}

      {cfg.type === 'lock' && (
        <LockView key={minigame.id} config={cfg} onSolved={() => onComplete('solved')} />
      )}
      {cfg.type === 'hotCold' && (
        <HotColdView
          key={minigame.id}
          config={cfg}
          game={game}
          state={state}
          muted={muted}
          inline={inline}
          simulateMode={simulateMode}
          onMoveSimulatedPosition={onMoveSimulatedPosition}
          onSolved={() => onComplete('solved')}
        />
      )}
      {cfg.type === 'uvLight' && (
        <UvLightView
          key={minigame.id}
          config={cfg}
          game={game}
          onSolved={() => onComplete('solved')}
        />
      )}
      {cfg.type === 'hotspot' && (
        <HotspotView
          key={minigame.id}
          config={cfg}
          game={game}
          onSolved={() => onComplete('solved')}
        />
      )}
      {cfg.type === 'morse' && (
        <MorseView
          key={minigame.id}
          config={cfg}
          muted={muted}
          onSolved={() => onComplete('solved')}
        />
      )}
      {cfg.type === 'compass' && (
        <CompassView
          key={minigame.id}
          config={cfg}
          onSolved={() => onComplete('solved')}
        />
      )}
      {cfg.type === 'shake' && (
        <ShakeView
          key={minigame.id}
          config={cfg}
          onSolved={() => onComplete('solved')}
        />
      )}
      {cfg.type === 'radio' && (
        <RadioView
          key={minigame.id}
          config={cfg}
          muted={muted}
          onSolved={() => onComplete('solved')}
        />
      )}
      {cfg.type === 'cipher' && (
        <CipherView
          key={minigame.id}
          config={cfg}
          onSolved={() => onComplete('solved')}
        />
      )}

      <button
        type="button"
        onClick={onClose}
        className="w-full rounded-xl border border-slate-200 py-2 text-xs font-medium text-slate-500 hover:bg-slate-50"
      >
        {t('common.close')}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 1. Zahlenschloss / Kryptex
// ---------------------------------------------------------------------------
const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

function LockView({
  config,
  onSolved,
}: {
  config: LockMinigameConfig;
  onSolved: () => void;
}) {
  const { t } = useI18n();
  const alphabet = config.wheelMode === 'letters' ? LETTERS : DIGITS;
  const solution = (config.solution || (config.wheelMode === 'letters' ? 'ABC' : '000'))
    .toUpperCase()
    .trim();
  const wheelCount = Math.max(1, solution.length);

  const [indices, setIndices] = useState<number[]>(() => Array(wheelCount).fill(0));
  const [error, setError] = useState<string | null>(null);
  const [showHint, setShowHint] = useState(false);

  const stepWheel = (idx: number, delta: number) => {
    setError(null);
    navigator.vibrate?.(15);
    setIndices((prev) =>
      prev.map((val, i) => (i === idx ? (val + delta + alphabet.length) % alphabet.length : val))
    );
  };

  const handleCheck = () => {
    const attempt = indices.map((i) => alphabet[i]).join('');
    if (attempt === solution) {
      navigator.vibrate?.([30, 40, 60]);
      onSolved();
    } else {
      navigator.vibrate?.(90);
      setError(t('minigame.lock.wrong'));
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-center gap-2 rounded-2xl bg-slate-900 px-3 py-4">
        {indices.map((val, idx) => (
          <div key={idx} className="flex flex-col items-center gap-1">
            <button
              type="button"
              aria-label={t('minigame.lock.wheelUp', { n: idx + 1 })}
              onClick={() => stepWheel(idx, 1)}
              className="flex h-8 w-11 items-center justify-center rounded-lg bg-slate-700 text-slate-200 hover:bg-slate-600 active:scale-95"
            >
              <ChevronUp className="h-4 w-4" />
            </button>
            <div className="flex h-14 w-11 items-center justify-center rounded-xl border-2 border-amber-400/70 bg-gradient-to-b from-slate-100 via-white to-slate-200 font-mono text-2xl font-bold text-slate-900 shadow-inner dark:from-slate-700 dark:via-slate-800 dark:to-slate-900 dark:text-amber-200">
              {alphabet[val]}
            </div>
            <button
              type="button"
              aria-label={t('minigame.lock.wheelDown', { n: idx + 1 })}
              onClick={() => stepWheel(idx, -1)}
              className="flex h-8 w-11 items-center justify-center rounded-lg bg-slate-700 text-slate-200 hover:bg-slate-600 active:scale-95"
            >
              <ChevronDown className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>

      {config.hint && (
        <div>
          <button
            type="button"
            onClick={() => setShowHint((h) => !h)}
            className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:underline"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            {t('minigame.lock.hintLabel')}
          </button>
          {showHint && (
            <p className="mt-1 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
              {config.hint}
            </p>
          )}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      <button
        type="button"
        onClick={handleCheck}
        className="w-full rounded-xl bg-amber-600 py-2.5 text-sm font-semibold text-white hover:bg-amber-700"
      >
        {t('minigame.lock.check')}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. Heiß-Kalt-Detektor / Geigerzähler
// ---------------------------------------------------------------------------
function HotColdView({
  config,
  game,
  state,
  muted,
  inline,
  simulateMode,
  onMoveSimulatedPosition,
  onSolved,
}: {
  config: HotColdMinigameConfig;
  game: GameDefinition;
  state: RuntimeState;
  muted: boolean;
  inline: boolean;
  simulateMode: boolean;
  onMoveSimulatedPosition?: (pos: LatLng) => void;
  onSolved: () => void;
}) {
  const { t } = useI18n();
  const audioCtxRef = useRef<AudioContext | null>(null);

  const targetZone = config.targetZoneId
    ? game.zones.find((z) => z.id === config.targetZoneId)
    : undefined;

  const targetPoint: LatLng | null = useMemo(() => {
    if (targetZone) return getZoneCenter(targetZone);
    if (
      typeof config.targetLat === 'number' &&
      !Number.isNaN(config.targetLat) &&
      typeof config.targetLng === 'number' &&
      !Number.isNaN(config.targetLng)
    ) {
      return { lat: config.targetLat, lng: config.targetLng };
    }
    return null;
  }, [targetZone, config.targetLat, config.targetLng]);

  const distance = useMemo(() => {
    if (!state.playerPosition) return null;
    if (targetZone) return distanceToZoneMeters(state.playerPosition, targetZone);
    if (targetPoint) return haversineDistanceMeters(state.playerPosition, targetPoint);
    return null;
  }, [state.playerPosition, targetZone, targetPoint]);

  const maxRange = Math.max(10, config.maxRangeMeters || 250);
  const triggerRadius = Math.max(1, config.triggerRadiusMeters || 25);

  const heat = useMemo(() => {
    if (distance === null) return 0;
    if (distance <= triggerRadius) return 100;
    const ratio = 1 - (distance - triggerRadius) / Math.max(1, maxRange - triggerRadius);
    return Math.max(0, Math.min(100, Math.round(ratio * 100)));
  }, [distance, maxRange, triggerRadius]);

  const found = distance !== null && distance <= triggerRadius;

  const label = found
    ? t('minigame.hotCold.found')
    : heat >= 80
    ? t('minigame.hotCold.hot')
    : heat >= 55
    ? t('minigame.hotCold.warm')
    : heat >= 25
    ? t('minigame.hotCold.cold')
    : t('minigame.hotCold.ice');

  // Cleanup AudioContext on unmount
  useEffect(() => {
    return () => {
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, []);

  // Sonar beep & vibration scaling with heat
  useEffect(() => {
    if (distance === null) return;
    if (config.soundEnabled === false || muted) return;

    const intervalMs = Math.round(1800 - (heat / 100) * (1800 - 220));
    const tick = () => {
      navigator.vibrate?.(found ? 80 : 30);
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
          audioCtxRef.current = new AudioCtx();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === 'suspended') {
          void ctx.resume().catch(() => {});
        }
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = found ? 980 : 360 + heat * 5.2;
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.09);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.1);
      } catch {
        // Audio nicht verfügbar
      }
    };

    const id = window.setInterval(tick, intervalMs);
    return () => window.clearInterval(id);
  }, [distance, heat, found, config.soundEnabled, muted]);

  if (!targetPoint && !targetZone) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
        {t('minigame.hotCold.noTarget')}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-slate-200 bg-slate-900 p-4 text-center text-white space-y-2">
        <div
          className={`text-lg font-extrabold tracking-wide ${
            found
              ? 'text-emerald-400'
              : heat >= 80
              ? 'text-rose-400'
              : heat >= 55
              ? 'text-amber-300'
              : 'text-sky-300'
          }`}
        >
          {distance === null ? '—' : label}
        </div>
        <div className="h-4 w-full overflow-hidden rounded-full bg-slate-700">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${distance === null ? 0 : Math.max(4, heat)}%`,
              background:
                'linear-gradient(90deg, #38bdf8 0%, #facc15 50%, #f97316 80%, #ef4444 100%)',
            }}
          />
        </div>
        <div className="text-xs text-slate-300 font-mono">
          {distance === null
            ? t('minigame.hotCold.waitingGps')
            : t('minigame.hotCold.distance', { dist: formatDistance(distance) })}
        </div>
      </div>

      {!inline && simulateMode && onMoveSimulatedPosition && (
        <div className="space-y-1">
          <p className="text-[11px] text-blue-700">{t('minigame.hotCold.simHint')}</p>
          <MapCanvas
            center={state.playerPosition ?? targetPoint ?? game.meta.startLocation}
            zoom={15}
            zones={game.zones}
            zoneStates={state.zoneStates}
            playerPosition={state.playerPosition}
            startLocation={game.meta.startLocation}
            onMapClick={onMoveSimulatedPosition}
            className="h-[190px] w-full rounded-xl border border-slate-200 cursor-crosshair"
          />
        </div>
      )}

      <button
        type="button"
        disabled={!found}
        onClick={onSolved}
        className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400"
      >
        {t('minigame.hotCold.confirm')}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. Virtuelle UV-Lampe / Rubbelbild
// ---------------------------------------------------------------------------
function UvLightView({
  config,
  game,
  onSolved,
}: {
  config: UvLightMinigameConfig;
  game: GameDefinition;
  onSolved: () => void;
}) {
  const { t } = useI18n();
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  const imageAsset = config.mediaId
    ? game.media.find((m) => m.id === config.mediaId && m.kind === 'image')
    : undefined;
  const radius = Math.max(30, config.spotlightRadiusPx ?? 64);

  const updatePointer = (clientX: number, clientY: number) => {
    const el = boxRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const y = Math.max(0, Math.min(rect.height, clientY - rect.top));
    setPos({ x, y });

    const secretX = (config.secretXPercent / 100) * rect.width;
    const secretY = (config.secretYPercent / 100) * rect.height;
    if (Math.hypot(x - secretX, y - secretY) <= radius * 0.9) {
      setRevealed(true);
    }
  };

  const handleVerify = (e: React.FormEvent) => {
    e.preventDefault();
    const expected = (config.verifyCode ?? '').trim().toLowerCase();
    if (codeInput.trim().toLowerCase() === expected) {
      setError(null);
      onSolved();
    } else {
      setError(t('minigame.uv.wrongCode'));
    }
  };

  return (
    <div className="space-y-3">
      <p className="text-[11px] text-slate-500">{t('minigame.uv.instruction')}</p>
      <div
        ref={boxRef}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          updatePointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (e.buttons > 0 || e.pointerType === 'mouse') {
            updatePointer(e.clientX, e.clientY);
          }
        }}
        className="relative h-[240px] w-full touch-none select-none overflow-hidden rounded-2xl border border-violet-500/40 bg-slate-950 cursor-none"
      >
        {imageAsset && (
          <img
            src={imageAsset.url}
            alt={imageAsset.label}
            draggable={false}
            className="h-full w-full object-cover opacity-35 brightness-50"
          />
        )}

        {/* Secret UV text layer clipped to spotlight */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            clipPath: pos
              ? `circle(${radius}px at ${pos.x}px ${pos.y}px)`
              : 'circle(0px at -100px -100px)',
          }}
        >
          <div
            className="absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-lg px-2 py-1 font-mono text-lg font-black tracking-widest text-fuchsia-200"
            style={{
              left: `${config.secretXPercent}%`,
              top: `${config.secretYPercent}%`,
              textShadow: '0 0 8px #d946ef, 0 0 18px #a855f7, 0 0 28px #38bdf8',
            }}
          >
            {config.secretText}
          </div>
        </div>

        {/* Radial violet UV spotlight glow */}
        {pos && (
          <div
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{
              left: pos.x,
              top: pos.y,
              width: radius * 2,
              height: radius * 2,
              background:
                'radial-gradient(circle, rgba(168,85,247,0.34) 0%, rgba(139,92,246,0.16) 55%, rgba(0,0,0,0) 75%)',
              boxShadow: 'inset 0 0 24px rgba(192,132,252,0.35)',
            }}
          />
        )}
      </div>

      {revealed && (
        <div className="rounded-xl border border-violet-200 bg-violet-50 px-3 py-1.5 text-center text-xs font-semibold text-violet-800">
          {t('minigame.uv.found')}
        </div>
      )}

      {config.verifyCode?.trim() ? (
        <form onSubmit={handleVerify} className="space-y-2">
          <label className="block text-xs font-semibold text-slate-600">
            {t('minigame.uv.verifyLabel')}
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={codeInput}
              onChange={(e) => {
                setCodeInput(e.target.value);
                setError(null);
              }}
              placeholder={t('minigame.uv.verifyPlaceholder')}
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono uppercase"
            />
            <button
              type="submit"
              className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700"
            >
              {t('minigame.uv.verifyButton')}
            </button>
          </div>
          {error && <p className="text-xs font-medium text-red-600">{error}</p>}
        </form>
      ) : (
        <button
          type="button"
          disabled={!revealed}
          onClick={onSolved}
          className="w-full rounded-xl bg-violet-600 py-2.5 text-sm font-semibold text-white hover:bg-violet-700 disabled:bg-slate-200 disabled:text-slate-400"
        >
          {t('minigame.uv.continue')}
        </button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4. Bild-Hotspots / Point & Click
// ---------------------------------------------------------------------------
function HotspotView({
  config,
  game,
  onSolved,
}: {
  config: HotspotMinigameConfig;
  game: GameDefinition;
  onSolved: () => void;
}) {
  const { t } = useI18n();
  const [marker, setMarker] = useState<{ x: number; y: number; hit: boolean } | null>(null);
  const [missText, setMissText] = useState<string | null>(null);
  const [won, setWon] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const imageAsset = config.mediaId
    ? game.media.find((m) => m.id === config.mediaId && m.kind === 'image')
    : undefined;

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (won) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const xPercent = ((e.clientX - rect.left) / rect.width) * 100;
    const yPercent = ((e.clientY - rect.top) / rect.height) * 100;
    const dist = Math.hypot(xPercent - config.targetXPercent, yPercent - config.targetYPercent);

    if (dist <= Math.max(3, config.radiusPercent)) {
      setMarker({ x: config.targetXPercent, y: config.targetYPercent, hit: true });
      setMissText(null);
      setWon(true);
      navigator.vibrate?.([30, 30, 60]);
      timerRef.current = window.setTimeout(() => {
        onSolved();
      }, 450);
    } else {
      setMarker({ x: xPercent, y: yPercent, hit: false });
      setMissText(config.missMessage || t('minigame.hotspot.defaultMiss'));
      navigator.vibrate?.(50);
    }
  };

  return (
    <div className="space-y-2.5">
      <p className="text-[11px] text-slate-500">{t('minigame.hotspot.tapHint')}</p>
      <div
        onClick={handleClick}
        className="relative overflow-hidden rounded-2xl border border-slate-300 bg-slate-900 cursor-crosshair select-none"
      >
        {imageAsset ? (
          <img
            src={imageAsset.url}
            alt={imageAsset.label}
            draggable={false}
            className="block w-full max-h-[300px] object-contain"
          />
        ) : (
          <div className="h-[220px] w-full bg-[radial-gradient(circle_at_center,_#334155_1px,_transparent_1px)] bg-[length:20px_20px]" />
        )}

        {marker && (
          <div
            className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-4 ${
              marker.hit
                ? 'h-12 w-12 border-emerald-400 bg-emerald-400/25 shadow-[0_0_20px_#34d399]'
                : 'h-9 w-9 border-red-500 bg-red-500/20 animate-ping'
            }`}
            style={{ left: `${marker.x}%`, top: `${marker.y}%` }}
          />
        )}
      </div>

      {won && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
          {t('minigame.hotspot.hit')}
        </div>
      )}
      {!won && missText && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
          {missText}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 5. Morse- & Vibrations-Rätsel
// ---------------------------------------------------------------------------
function MorseView({
  config,
  muted,
  onSolved,
}: {
  config: MorseMinigameConfig;
  muted: boolean;
  onSolved: () => void;
}) {
  const { t } = useI18n();
  const [playing, setPlaying] = useState(false);
  const [lampOn, setLampOn] = useState(false);
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  const timersRef = useRef<number[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const oscRef = useRef<OscillatorNode | null>(null);
  const gainRef = useRef<GainNode | null>(null);

  const stopPlayback = () => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
    if (oscRef.current) {
      try {
        oscRef.current.stop();
      } catch {
        // ignore
      }
      oscRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    gainRef.current = null;
    navigator.vibrate?.(0);
    setLampOn(false);
    setPlaying(false);
  };

  useEffect(() => {
    return () => stopPlayback();
  }, []);

  const handlePlay = () => {
    if (playing) {
      stopPlayback();
      return;
    }
    const unitMs = config.unitMs ?? 180;
    const timeline = morseToTimeline(config.morseText, unitMs);
    if (timeline.length === 0) return;

    setPlaying(true);
    setError(null);

    const vibPattern = morseToVibrationPattern(config.morseText, unitMs);
    if (vibPattern.length > 0) {
      navigator.vibrate?.(vibPattern);
    }

    let gain: GainNode | null = null;
    let ctx: AudioContext | null = null;
    if (!muted) {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          ctx = new AudioCtx();
          const osc = ctx.createOscillator();
          gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.value = 650;
          gain.gain.value = 0;
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          audioCtxRef.current = ctx;
          oscRef.current = osc;
          gainRef.current = gain;
        }
      } catch {
        // ignore audio errors
      }
    }

    let offset = 0;
    for (const step of timeline) {
      const startId = window.setTimeout(() => {
        setLampOn(step.on);
        if (gainRef.current && audioCtxRef.current) {
          gainRef.current.gain.setValueAtTime(
            step.on ? 0.14 : 0,
            audioCtxRef.current.currentTime
          );
        }
      }, offset);
      timersRef.current.push(startId);
      offset += step.durationMs;
    }

    const endId = window.setTimeout(() => {
      stopPlayback();
    }, offset + 60);
    timersRef.current.push(endId);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const expected = (config.expectedAnswer || config.morseText).trim().toUpperCase();
    if (answer.trim().toUpperCase() === expected) {
      stopPlayback();
      onSolved();
    } else {
      setError(t('minigame.morse.wrong'));
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col items-center gap-3 rounded-2xl bg-slate-900 px-4 py-5">
        <div
          className={`flex h-20 w-20 items-center justify-center rounded-full border-4 transition-all duration-75 ${
            lampOn
              ? 'border-amber-200 bg-amber-400 text-slate-900 dark:text-slate-900 shadow-[0_0_32px_#fbbf24]'
              : 'border-slate-700 bg-slate-800 text-slate-500'
          }`}
        >
          <span className="text-[10px] font-bold tracking-widest">
            {lampOn ? t('minigame.morse.lampOn') : t('minigame.morse.lampOff')}
          </span>
        </div>
        <button
          type="button"
          onClick={handlePlay}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white ${
            playing ? 'bg-red-600 hover:bg-red-700' : 'bg-sky-600 hover:bg-sky-700'
          }`}
        >
          {playing ? (
            <>
              <Square className="h-3.5 w-3.5" /> {t('minigame.morse.stop')}
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5" /> {t('minigame.morse.play')}
            </>
          )}
        </button>
      </div>

      {config.showCheatSheet && (
        <div className="rounded-xl border border-slate-200 bg-slate-50">
          <button
            type="button"
            onClick={() => setSheetOpen((o) => !o)}
            className="flex w-full items-center justify-between px-3 py-2 text-xs font-semibold text-slate-700"
          >
            <span>{t('minigame.morse.cheatSheet')}</span>
            {sheetOpen ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
          {sheetOpen && (
            <div className="grid grid-cols-4 gap-1 border-t border-slate-200 p-2 font-mono text-[11px] sm:grid-cols-6">
              {Object.entries(MORSE_TABLE).map(([ch, code]) => (
                <div
                  key={ch}
                  className="flex items-center justify-between rounded bg-white px-1.5 py-0.5 border border-slate-100"
                >
                  <span className="font-bold text-slate-900">{ch}</span>
                  <span className="text-sky-700">{code}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-2">
        <label className="block text-xs font-semibold text-slate-600">
          {t('minigame.morse.answerLabel')}
        </label>
        <div className="flex gap-2">
          <input
            type="text"
            value={answer}
            onChange={(e) => {
              setAnswer(e.target.value);
              setError(null);
            }}
            placeholder={t('minigame.morse.answerPlaceholder')}
            className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm uppercase"
          />
          <button
            type="submit"
            className="rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700"
          >
            {t('minigame.morse.check')}
          </button>
        </div>
        {error && <p className="text-xs font-medium text-red-600">{error}</p>}
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 6. Echter Kompass & Himmelsrichtung (DeviceOrientation + Slider Fallback)
// ---------------------------------------------------------------------------
function angularDiffDeg(a: number, b: number): number {
  const diff = Math.abs((((a - b) % 360) + 540) % 360 - 180);
  return diff;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeArcWedge(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number
): string {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

function CompassView({
  config,
  onSolved,
}: {
  config: CompassMinigameConfig;
  onSolved: () => void;
}) {
  const { t } = useI18n();
  const target = ((config.targetBearingDeg % 360) + 360) % 360;
  const tolerance = Math.max(5, Math.min(90, config.toleranceDeg || 20));
  const holdSeconds = Math.max(0.5, config.holdSeconds ?? 2);

  const [heading, setHeading] = useState<number>(0);
  const [sensorActive, setSensorActive] = useState(false);
  const [needsPermission, setNeedsPermission] = useState(() => {
    const ctor = window.DeviceOrientationEvent as
      | (typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> })
      | undefined;
    return typeof ctor?.requestPermission === 'function';
  });
  const [holdProgress, setHoldProgress] = useState(0);
  const [showHint, setShowHint] = useState(false);
  const solvedRef = useRef(false);

  const inTarget = angularDiffDeg(heading, target) <= tolerance;

  useEffect(() => {
    if (needsPermission) return;
    const handleOrientation = (evt: DeviceOrientationEvent) => {
      const webkit = (evt as DeviceOrientationEvent & { webkitCompassHeading?: number })
        .webkitCompassHeading;
      let next: number | null = null;
      if (typeof webkit === 'number' && !Number.isNaN(webkit)) {
        next = webkit;
      } else if (typeof evt.alpha === 'number' && !Number.isNaN(evt.alpha)) {
        next = (360 - evt.alpha) % 360;
      }
      if (next !== null) {
        setSensorActive(true);
        setHeading(Math.round(((next % 360) + 360) % 360));
      }
    };
    window.addEventListener('deviceorientation', handleOrientation, true);
    return () => window.removeEventListener('deviceorientation', handleOrientation, true);
  }, [needsPermission]);

  const requestCompassPermission = async () => {
    try {
      const ctor = window.DeviceOrientationEvent as unknown as {
        requestPermission?: () => Promise<string>;
      };
      if (typeof ctor?.requestPermission === 'function') {
        const res = await ctor.requestPermission();
        if (res === 'granted') {
          setNeedsPermission(false);
        }
      }
    } catch {
      // Fallback-Slider bleibt nutzbar
    }
  };

  useEffect(() => {
    if (solvedRef.current) return;
    if (!inTarget) {
      setHoldProgress(0);
      return;
    }
    const stepMs = 100;
    const inc = (stepMs / (holdSeconds * 1000)) * 100;
    const id = window.setInterval(() => {
      setHoldProgress((prev) => {
        const next = Math.min(100, prev + inc);
        if (next >= 100 && !solvedRef.current) {
          solvedRef.current = true;
          navigator.vibrate?.([40, 30, 80]);
          window.setTimeout(onSolved, 200);
        }
        return next;
      });
    }, stepMs);
    return () => window.clearInterval(id);
  }, [inTarget, holdSeconds, onSolved]);

  const wedgePath = describeArcWedge(100, 100, 78, target - tolerance, target + tolerance);

  return (
    <div className="space-y-3">
      <div className="flex flex-col items-center gap-2 rounded-2xl bg-slate-900 px-4 py-4 text-white">
        <svg viewBox="0 0 200 200" className="h-44 w-44">
          <circle cx="100" cy="100" r="82" fill="#0f172a" stroke="#334155" strokeWidth="4" />
          <path d={wedgePath} fill={inTarget ? '#10b981' : '#0ea5e9'} fillOpacity="0.28" />
          <text x="100" y="14" textAnchor="middle" fill="#cbd5e1" fontSize="11" fontWeight="700">N</text>
          <text x="190" y="104" textAnchor="middle" fill="#cbd5e1" fontSize="11" fontWeight="700">O</text>
          <text x="100" y="195" textAnchor="middle" fill="#cbd5e1" fontSize="11" fontWeight="700">S</text>
          <text x="10" y="104" textAnchor="middle" fill="#cbd5e1" fontSize="11" fontWeight="700">W</text>
          <g transform={`rotate(${heading} 100 100)`}>
            <polygon points="100,26 92,100 108,100" fill={inTarget ? '#34d399' : '#f43f5e'} />
            <polygon points="100,174 92,100 108,100" fill="#64748b" />
          </g>
          <circle cx="100" cy="100" r="6" fill="#f8fafc" />
        </svg>

        <div className="text-center">
          <div className="font-mono text-2xl font-bold">{heading}°</div>
          <div className="text-xs text-slate-300">
            {inTarget
              ? t('minigame.compass.holding')
              : t('minigame.compass.targetLabel', { deg: target, tol: tolerance })}
          </div>
        </div>

        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-700">
          <div
            className="h-full rounded-full bg-emerald-400 transition-all duration-100"
            style={{ width: `${holdProgress}%` }}
          />
        </div>

        {needsPermission && (
          <button
            type="button"
            onClick={() => void requestCompassPermission()}
            className="mt-1 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-500"
          >
            {t('minigame.compass.enableSensor')}
          </button>
        )}
      </div>

      {!sensorActive && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
          <p className="text-[11px] text-slate-600">{t('minigame.compass.manualFallback')}</p>
          <input
            type="range"
            min={0}
            max={359}
            value={heading}
            onChange={(e) => setHeading(Number(e.target.value))}
            className="w-full accent-teal-600"
          />
          <div className="flex justify-center gap-1.5">
            {[
              { label: 'N', deg: 0 },
              { label: 'O', deg: 90 },
              { label: 'S', deg: 180 },
              { label: 'W', deg: 270 },
            ].map((dir) => (
              <button
                key={dir.label}
                type="button"
                onClick={() => setHeading(dir.deg)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-bold text-slate-700 hover:bg-teal-50"
              >
                {dir.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {config.hint && (
        <div>
          <button
            type="button"
            onClick={() => setShowHint((h) => !h)}
            className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            {t('minigame.lock.hintLabel')}
          </button>
          {showHint && (
            <p className="mt-1 rounded-lg bg-teal-50 border border-teal-200 px-3 py-2 text-xs text-teal-900">
              {config.hint}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 7. Schüttel-Geste (DeviceMotion + Button Fallback)
// ---------------------------------------------------------------------------
function ShakeView({
  config,
  onSolved,
}: {
  config: ShakeMinigameConfig;
  onSolved: () => void;
}) {
  const { t } = useI18n();
  const targetShakes = Math.max(1, config.targetShakes || 5);
  const sensitivity = Math.max(6, config.sensitivity || 15);

  const [shakes, setShakes] = useState(0);
  const [pulse, setPulse] = useState(false);
  const [needsPermission, setNeedsPermission] = useState(() => {
    const ctor = window.DeviceMotionEvent as
      | (typeof DeviceMotionEvent & { requestPermission?: () => Promise<string> })
      | undefined;
    return typeof ctor?.requestPermission === 'function';
  });
  const lastShakeRef = useRef(0);
  const solvedRef = useRef(false);

  const registerShake = () => {
    if (solvedRef.current) return;
    const now = Date.now();
    if (now - lastShakeRef.current < 280) return;
    lastShakeRef.current = now;
    navigator.vibrate?.(35);
    setPulse(true);
    window.setTimeout(() => setPulse(false), 180);

    setShakes((prev) => {
      const next = Math.min(targetShakes, prev + 1);
      if (next >= targetShakes && !solvedRef.current) {
        solvedRef.current = true;
        navigator.vibrate?.([40, 30, 80]);
        window.setTimeout(onSolved, 250);
      }
      return next;
    });
  };

  useEffect(() => {
    if (needsPermission) return;
    const handleMotion = (evt: DeviceMotionEvent) => {
      const acc = evt.accelerationIncludingGravity;
      if (!acc) return;
      const magnitude = Math.sqrt(
        (acc.x ?? 0) ** 2 + (acc.y ?? 0) ** 2 + (acc.z ?? 0) ** 2
      );
      if (Math.abs(magnitude - 9.81) >= sensitivity) {
        registerShake();
      }
    };
    window.addEventListener('devicemotion', handleMotion);
    return () => window.removeEventListener('devicemotion', handleMotion);
  }, [needsPermission, sensitivity]);

  const requestMotionPermission = async () => {
    try {
      const ctor = window.DeviceMotionEvent as unknown as {
        requestPermission?: () => Promise<string>;
      };
      if (typeof ctor?.requestPermission === 'function') {
        const res = await ctor.requestPermission();
        if (res === 'granted') {
          setNeedsPermission(false);
        }
      }
    } catch {
      // Button-Fallback bleibt nutzbar
    }
  };

  const progress = Math.round((shakes / targetShakes) * 100);

  return (
    <div className="space-y-3">
      <div className="flex flex-col items-center gap-3 rounded-2xl bg-slate-900 px-4 py-5 text-white">
        <div
          className={`flex h-20 w-20 items-center justify-center rounded-2xl border-2 transition-transform duration-150 ${
            pulse
              ? 'scale-110 rotate-12 border-orange-300 bg-orange-500/40'
              : 'border-slate-600 bg-slate-800'
          }`}
        >
          <Smartphone className="h-10 w-10 text-orange-400" />
        </div>
        <div className="font-mono text-lg font-bold">
          {shakes} / {targetShakes}
        </div>
        <div className="h-3 w-full overflow-hidden rounded-full bg-slate-700">
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all duration-150"
            style={{ width: `${progress}%` }}
          />
        </div>
        {needsPermission && (
          <button
            type="button"
            onClick={() => void requestMotionPermission()}
            className="rounded-lg bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-500"
          >
            {t('minigame.shake.enableSensor')}
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={registerShake}
        className="w-full rounded-xl bg-orange-600 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 active:scale-[0.98]"
      >
        {t('minigame.shake.button')}
      </button>

      {config.hint && (
        <p className="rounded-lg bg-orange-50 border border-orange-200 px-3 py-2 text-xs text-orange-900">
          {config.hint}
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 8. Virtuelles Funkgerät / Frequenz-Tuner
// ---------------------------------------------------------------------------

function RadioView({
  config,
  muted,
  onSolved,
}: {
  config: RadioMinigameConfig;
  muted: boolean;
  onSolved: () => void;
}) {
  const { t } = useI18n();
  const minFreq = config.minFreqMhz;
  const maxFreq = Math.max(minFreq + 1, config.maxFreqMhz);
  const initialFreq = useMemo(() => {
    const mid = Number(((minFreq + maxFreq) / 2).toFixed(1));
    if (Math.abs(mid - config.targetFreqMhz) < 1.5) {
      return Number(Math.max(minFreq, config.targetFreqMhz - 4.2).toFixed(1));
    }
    return mid;
  }, [minFreq, maxFreq, config.targetFreqMhz]);

  const [freq, setFreq] = useState(initialFreq);
  const [audioOn, setAudioOn] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [error, setError] = useState(false);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const noiseGainRef = useRef<GainNode | null>(null);
  const toneGainRef = useRef<GainNode | null>(null);

  const signal = computeRadioSignalStrength(freq, config.targetFreqMhz, config.toleranceMhz);
  const locked = signal >= 0.98;
  const signalPct = Math.round(signal * 100);
  const displayedText = scrambleTransmissionText(config.transmissionText, signal);

  const stopRadioAudio = () => {
    try {
      void audioCtxRef.current?.close();
    } catch {
      // ignore
    }
    audioCtxRef.current = null;
    noiseGainRef.current = null;
    toneGainRef.current = null;
  };

  useEffect(() => {
    if (!audioOn || muted) {
      stopRadioAudio();
      return;
    }
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    try {
      const ctx = new AudioCtx();
      // Weißes Rauschen
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuffer;
      noiseSrc.loop = true;
      const noiseGain = ctx.createGain();
      noiseGain.gain.value = 0.06;
      noiseSrc.connect(noiseGain).connect(ctx.destination);
      noiseSrc.start();

      // Trägerton bei gutem Signal
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = 660;
      const toneGain = ctx.createGain();
      toneGain.gain.value = 0;
      osc.connect(toneGain).connect(ctx.destination);
      osc.start();

      audioCtxRef.current = ctx;
      noiseGainRef.current = noiseGain;
      toneGainRef.current = toneGain;
    } catch {
      setAudioOn(false);
    }
    return () => stopRadioAudio();
  }, [audioOn, muted]);

  useEffect(() => {
    if (noiseGainRef.current) {
      noiseGainRef.current.gain.value = Math.max(0.004, (1 - signal) * 0.08);
    }
    if (toneGainRef.current) {
      toneGainRef.current.gain.value = signal > 0.7 ? (signal - 0.7) * 0.08 : 0;
    }
  }, [signal]);

  const stepFreq = (delta: number) => {
    setFreq((prev) => {
      const next = Math.max(minFreq, Math.min(maxFreq, Number((prev + delta).toFixed(1))));
      return next;
    });
  };

  const handleConfirm = () => {
    if (!locked) return;
    const expected = config.verifyCode?.trim();
    if (expected && codeInput.trim().toLowerCase() !== expected.toLowerCase()) {
      setError(true);
      return;
    }
    setError(false);
    stopRadioAudio();
    onSolved();
  };

  return (
    <div className="space-y-3">
      <div className="rounded-2xl bg-slate-900 p-4 text-white space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
              {t('minigame.radio.frequencyLabel')}
            </div>
            <div className="font-mono text-3xl font-extrabold tracking-tight text-emerald-400">
              {freq.toFixed(1)} <span className="text-sm text-slate-400">MHz</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                locked
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/50'
                  : 'bg-slate-800 text-slate-400 border border-slate-700'
              }`}
            >
              {locked ? t('minigame.radio.locked') : `${signalPct}%`}
            </span>
            {!muted && (
              <button
                type="button"
                onClick={() => setAudioOn((on) => !on)}
                title={t('minigame.radio.audioToggle')}
                className={`rounded-lg border p-1.5 ${
                  audioOn
                    ? 'border-emerald-400 bg-emerald-600 text-white'
                    : 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {audioOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              </button>
            )}
          </div>
        </div>

        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className={`h-full rounded-full transition-all duration-150 ${
              locked ? 'bg-emerald-400' : signal > 0.5 ? 'bg-amber-400' : 'bg-sky-500'
            }`}
            style={{ width: `${Math.max(4, signalPct)}%` }}
          />
        </div>

        <input
          type="range"
          min={minFreq}
          max={maxFreq}
          step={0.1}
          value={freq}
          onChange={(e) => setFreq(Number(e.target.value))}
          className="w-full accent-emerald-400"
        />

        <div className="grid grid-cols-4 gap-1.5">
          {[-1, -0.1, 0.1, 1].map((delta) => (
            <button
              key={delta}
              type="button"
              onClick={() => stepFreq(delta)}
              className="rounded-lg bg-slate-800 py-1.5 text-xs font-mono font-semibold text-slate-200 hover:bg-slate-700"
            >
              {delta > 0 ? `+${delta.toFixed(1)}` : delta.toFixed(1)}
            </button>
          ))}
        </div>

        <div
          className={`rounded-xl border p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap ${
            locked
              ? 'border-emerald-400/50 bg-emerald-950/60 text-emerald-200'
              : 'border-slate-700 bg-slate-950 text-slate-400'
          }`}
        >
          {displayedText}
        </div>
      </div>

      {config.verifyCode?.trim() ? (
        <div className="space-y-2">
          <input
            type="text"
            value={codeInput}
            onChange={(e) => {
              setCodeInput(e.target.value);
              setError(false);
            }}
            placeholder={t('minigame.radio.codePlaceholder')}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono"
          />
          {error && (
            <p className="text-xs font-medium text-red-600">{t('minigame.radio.wrongCode')}</p>
          )}
        </div>
      ) : null}

      <button
        type="button"
        disabled={!locked}
        onClick={handleConfirm}
        className="w-full rounded-xl bg-sky-600 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 disabled:bg-slate-200 disabled:text-slate-400"
      >
        {t('minigame.radio.confirmBtn')}
      </button>

      {config.hint && (
        <p className="rounded-lg bg-sky-50 border border-sky-200 px-3 py-2 text-xs text-sky-900">
          {config.hint}
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 9. Drehbare Chiffrierscheibe (Caesar-Rad)
// ---------------------------------------------------------------------------

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

function CipherView({
  config,
  onSolved,
}: {
  config: CipherMinigameConfig;
  onSolved: () => void;
}) {
  const { t } = useI18n();
  const [wheelShift, setWheelShift] = useState(0);
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState(false);

  const ciphertext = useMemo(
    () => caesarShift(config.plaintext, config.shift),
    [config.plaintext, config.shift]
  );
  const liveDecoded = useMemo(
    () => caesarShift(ciphertext, -wheelShift),
    [ciphertext, wheelShift]
  );

  const expected = (config.expectedAnswer?.trim() || config.plaintext).toLowerCase();
  const mappedLetter = ALPHABET[wheelShift % 26];

  const stepWheel = (delta: number) => {
    setWheelShift((prev) => (prev + delta + 26) % 26);
  };

  const handleCheck = () => {
    if (answer.trim().toLowerCase() !== expected) {
      setError(true);
      return;
    }
    setError(false);
    onSolved();
  };

  const cx = 120;
  const cy = 120;
  const outerR = 98;
  const innerR = 68;

  return (
    <div className="space-y-3">
      <div className="rounded-2xl bg-slate-900 p-4 text-center text-white space-y-2.5">
        <div className="text-[11px] font-mono text-violet-300">
          A → {mappedLetter} (+{wheelShift})
        </div>
        <div className="flex items-center justify-center">
          <svg
            viewBox="0 0 240 240"
            className="h-56 w-56 select-none"
            aria-label={t('minigame.cipher.wheelAria')}
          >
            {/* Äußerer fester Ring */}
            <circle cx={cx} cy={cy} r={114} fill="#1e293b" stroke="#475569" strokeWidth={2} />
            {ALPHABET.map((letter, idx) => {
              const angle = ((idx * 360) / 26 - 90) * (Math.PI / 180);
              const x = cx + outerR * Math.cos(angle);
              const y = cy + outerR * Math.sin(angle);
              return (
                <text
                  key={`o-${letter}`}
                  x={x}
                  y={y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={idx === 0 ? '#34d399' : '#e2e8f0'}
                  fontSize="11"
                  fontWeight={idx === 0 ? '700' : '600'}
                  fontFamily="ui-monospace, monospace"
                >
                  {letter}
                </text>
              );
            })}

            {/* Innerer drehbarer Ring */}
            <g
              style={{
                transform: `rotate(${-(wheelShift * 360) / 26}deg)`,
                transformOrigin: `${cx}px ${cy}px`,
                transition: 'transform 220ms ease-out',
              }}
            >
              <circle cx={cx} cy={cy} r={82} fill="#0f172a" stroke="#8b5cf6" strokeWidth={2} />
              {ALPHABET.map((letter, idx) => {
                const angle = ((idx * 360) / 26 - 90) * (Math.PI / 180);
                const x = cx + innerR * Math.cos(angle);
                const y = cy + innerR * Math.sin(angle);
                return (
                  <text
                    key={`i-${letter}`}
                    x={x}
                    y={y}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={idx === wheelShift ? '#fde68a' : '#c4b5fd'}
                    fontSize="10"
                    fontWeight="600"
                    fontFamily="ui-monospace, monospace"
                  >
                    {letter}
                  </text>
                );
              })}
            </g>

            {/* Nabe */}
            <circle cx={cx} cy={cy} r={46} fill="#1e1b4b" stroke="#a78bfa" strokeWidth={1.5} />
            <text
              x={cx}
              y={cy - 6}
              textAnchor="middle"
              fill="#e2e8f0"
              fontSize="12"
              fontWeight="700"
              fontFamily="ui-monospace, monospace"
            >
              +{wheelShift}
            </text>
            <text
              x={cx}
              y={cy + 12}
              textAnchor="middle"
              fill="#c4b5fd"
              fontSize="10"
              fontFamily="ui-monospace, monospace"
            >
              A={mappedLetter}
            </text>
          </svg>
        </div>

        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => stepWheel(-1)}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
          >
            <RotateCcw className="h-3.5 w-3.5" /> -1
          </button>
          <input
            type="range"
            min={0}
            max={25}
            value={wheelShift}
            onChange={(e) => setWheelShift(Number(e.target.value))}
            className="w-32 accent-violet-400"
          />
          <button
            type="button"
            onClick={() => stepWheel(1)}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
          >
            +1 <RotateCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5 text-xs">
        <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
          {t('minigame.cipher.ciphertextLabel')}
        </div>
        <div className="font-mono text-sm font-bold tracking-wider text-slate-900 break-words">
          {ciphertext}
        </div>
        {config.showLiveDecode !== false && (
          <div className="pt-1 border-t border-slate-200 text-violet-800 font-mono text-xs break-words">
            {t('minigame.cipher.liveDecodeLabel')}: <strong>{liveDecoded}</strong>
          </div>
        )}
      </div>

      <div className="flex gap-2">
        <input
          type="text"
          value={answer}
          onChange={(e) => {
            setAnswer(e.target.value);
            setError(false);
          }}
          placeholder={t('minigame.cipher.answerPlaceholder')}
          className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono"
        />
        <button
          type="button"
          onClick={handleCheck}
          className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700"
        >
          {t('minigame.cipher.checkBtn')}
        </button>
      </div>

      {error && (
        <p className="text-xs font-medium text-red-600">{t('minigame.cipher.wrongAnswer')}</p>
      )}

      {config.hint && (
        <p className="rounded-lg bg-violet-50 border border-violet-200 px-3 py-2 text-xs text-violet-900">
          {config.hint}
        </p>
      )}
    </div>
  );
}
