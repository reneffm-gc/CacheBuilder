import { Plus, Trash2 } from 'lucide-react';
import { encodeToMorse } from '../../engine/morse';
import { caesarShift } from '../../engine/radioCipher';
import {
  generateId,
  type GameDefinition,
  type MinigameConfig,
  type MinigameDef,
} from '../../engine/schema';
import { useI18n } from '../../i18n/I18nContext';

interface MinigamesTabProps {
  game: GameDefinition;
  updateGame: (updater: (prev: GameDefinition) => GameDefinition) => void;
}

function defaultConfigForType(
  type: MinigameConfig['type'],
  game: GameDefinition
): MinigameConfig {
  const firstImage = game.media.find((m) => m.kind === 'image')?.id;
  switch (type) {
    case 'lock':
      return {
        type: 'lock',
        wheelMode: 'digits',
        solution: '123',
        hint: '',
      };
    case 'hotCold':
      return {
        type: 'hotCold',
        targetZoneId: game.zones[0]?.id,
        maxRangeMeters: 250,
        triggerRadiusMeters: 30,
        soundEnabled: true,
      };
    case 'uvLight':
      return {
        type: 'uvLight',
        mediaId: firstImage,
        secretText: 'CODE: 123',
        secretXPercent: 50,
        secretYPercent: 50,
        spotlightRadiusPx: 64,
        verifyCode: '',
      };
    case 'hotspot':
      return {
        type: 'hotspot',
        mediaId: firstImage,
        targetXPercent: 50,
        targetYPercent: 50,
        radiusPercent: 12,
        missMessage: '',
      };
    case 'morse':
      return {
        type: 'morse',
        morseText: 'SOS',
        expectedAnswer: '',
        unitMs: 180,
        showCheatSheet: true,
      };
    case 'compass':
      return {
        type: 'compass',
        targetBearingDeg: 135,
        toleranceDeg: 20,
        holdSeconds: 2,
        hint: '',
      };
    case 'shake':
      return {
        type: 'shake',
        targetShakes: 5,
        sensitivity: 14,
        hint: '',
      };
    case 'radio':
      return {
        type: 'radio',
        minFreqMhz: 87.5,
        maxFreqMhz: 108.0,
        targetFreqMhz: 104.7,
        toleranceMhz: 0.2,
        transmissionText: 'Treffpunkt: Alte Eiche – Code 42',
        verifyCode: '',
        hint: '',
      };
    case 'cipher':
      return {
        type: 'cipher',
        plaintext: 'WALDSCHATZ',
        shift: 7,
        expectedAnswer: '',
        showLiveDecode: true,
        hint: '',
      };
  }
}

export function MinigamesTab({ game, updateGame }: MinigamesTabProps) {
  const { t } = useI18n();
  const images = game.media.filter((m) => m.kind === 'image');

  const addMinigame = () => {
    const mg: MinigameDef = {
      id: generateId('mg'),
      name: t('editor.minigames.newName', { n: game.minigames.length + 1 }),
      prompt: '',
      config: defaultConfigForType('lock', game),
    };
    updateGame((g) => ({ ...g, minigames: [...g.minigames, mg] }));
  };

  const patchMinigame = (id: string, updater: (m: MinigameDef) => MinigameDef) => {
    updateGame((g) => ({
      ...g,
      minigames: g.minigames.map((m) => (m.id === id ? updater(m) : m)),
    }));
  };

  const handleImagePick = (
    e: React.MouseEvent<HTMLDivElement>,
    onPick: (xPercent: number, yPercent: number) => void
  ) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * 100);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * 100);
    onPick(Math.max(0, Math.min(100, x)), Math.max(0, Math.min(100, y)));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">{t('editor.minigames.title')}</h2>
          <p className="text-xs text-slate-500">{t('editor.minigames.subtitle')}</p>
        </div>
        <button
          type="button"
          onClick={addMinigame}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" /> {t('editor.minigames.add')}
        </button>
      </div>

      {game.minigames.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          {t('editor.minigames.empty')}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {game.minigames.map((mg) => {
            const cfg = mg.config;
            const pickedImage =
              cfg.type === 'uvLight' || cfg.type === 'hotspot'
                ? images.find((im) => im.id === cfg.mediaId)
                : undefined;

            return (
              <div
                key={mg.id}
                className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={mg.name}
                    onChange={(e) => patchMinigame(mg.id, (m) => ({ ...m, name: e.target.value }))}
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      updateGame((g) => ({
                        ...g,
                        minigames: g.minigames.filter((m) => m.id !== mg.id),
                      }))
                    }
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      {t('editor.minigames.typeLabel')}
                    </label>
                    <select
                      value={cfg.type}
                      onChange={(e) =>
                        patchMinigame(mg.id, (m) => ({
                          ...m,
                          config: defaultConfigForType(
                            e.target.value as MinigameConfig['type'],
                            game
                          ),
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                    >
                      <option value="lock">{t('editor.minigames.type.lock')}</option>
                      <option value="hotCold">{t('editor.minigames.type.hotCold')}</option>
                      <option value="uvLight">{t('editor.minigames.type.uvLight')}</option>
                      <option value="hotspot">{t('editor.minigames.type.hotspot')}</option>
                      <option value="morse">{t('editor.minigames.type.morse')}</option>
                      <option value="compass">{t('editor.minigames.type.compass')}</option>
                      <option value="shake">{t('editor.minigames.type.shake')}</option>
                      <option value="radio">{t('editor.minigames.type.radio')}</option>
                      <option value="cipher">{t('editor.minigames.type.cipher')}</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {t('editor.minigames.promptLabel')}
                  </label>
                  <textarea
                    rows={2}
                    placeholder={t('editor.minigames.promptPlaceholder')}
                    value={mg.prompt}
                    onChange={(e) =>
                      patchMinigame(mg.id, (m) => ({ ...m, prompt: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>

                {/* LOCK */}
                {cfg.type === 'lock' && (
                  <div className="space-y-3 rounded-xl bg-amber-50/60 border border-amber-100 p-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          {t('editor.minigames.lock.mode')}
                        </label>
                        <select
                          value={cfg.wheelMode}
                          onChange={(e) =>
                            patchMinigame(mg.id, (m) => ({
                              ...m,
                              config:
                                m.config.type === 'lock'
                                  ? {
                                      ...m.config,
                                      wheelMode: e.target.value as 'digits' | 'letters',
                                    }
                                  : m.config,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                        >
                          <option value="digits">{t('editor.minigames.lock.modeDigits')}</option>
                          <option value="letters">{t('editor.minigames.lock.modeLetters')}</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          {t('editor.minigames.lock.solution')}
                        </label>
                        <input
                          type="text"
                          placeholder={t('editor.minigames.lock.solutionPlaceholder')}
                          value={cfg.solution}
                          onChange={(e) =>
                            patchMinigame(mg.id, (m) => ({
                              ...m,
                              config:
                                m.config.type === 'lock'
                                  ? {
                                      ...m.config,
                                      solution:
                                        m.config.wheelMode === 'digits'
                                          ? e.target.value.replace(/[^0-9]/g, '')
                                          : e.target.value.toUpperCase().replace(/[^A-Z]/g, ''),
                                    }
                                  : m.config,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono uppercase"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        {t('editor.minigames.lock.hint')}
                      </label>
                      <input
                        type="text"
                        value={cfg.hint || ''}
                        onChange={(e) =>
                          patchMinigame(mg.id, (m) => ({
                            ...m,
                            config:
                              m.config.type === 'lock'
                                ? { ...m.config, hint: e.target.value }
                                : m.config,
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                      />
                    </div>
                  </div>
                )}

                {/* HOT-COLD */}
                {cfg.type === 'hotCold' && (
                  <div className="space-y-3 rounded-xl bg-rose-50/60 border border-rose-100 p-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        {t('editor.minigames.hotCold.targetZone')}
                      </label>
                      <select
                        value={cfg.targetZoneId || ''}
                        onChange={(e) =>
                          patchMinigame(mg.id, (m) => ({
                            ...m,
                            config:
                              m.config.type === 'hotCold'
                                ? { ...m.config, targetZoneId: e.target.value || undefined }
                                : m.config,
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                      >
                        <option value="">{t('editor.minigames.hotCold.customCoords')}</option>
                        {game.zones.map((z) => (
                          <option key={z.id} value={z.id}>
                            {z.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    {!cfg.targetZoneId && (
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-600 mb-1">
                            {t('editor.overview.lat')}
                          </label>
                          <input
                            type="number"
                            step="0.00001"
                            value={cfg.targetLat ?? game.meta.startLocation.lat}
                            onChange={(e) =>
                              patchMinigame(mg.id, (m) => ({
                                ...m,
                                config:
                                  m.config.type === 'hotCold'
                                    ? { ...m.config, targetLat: Number(e.target.value) }
                                    : m.config,
                              }))
                            }
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-600 mb-1">
                            {t('editor.overview.lng')}
                          </label>
                          <input
                            type="number"
                            step="0.00001"
                            value={cfg.targetLng ?? game.meta.startLocation.lng}
                            onChange={(e) =>
                              patchMinigame(mg.id, (m) => ({
                                ...m,
                                config:
                                  m.config.type === 'hotCold'
                                    ? { ...m.config, targetLng: Number(e.target.value) }
                                    : m.config,
                              }))
                            }
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono"
                          />
                        </div>
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          {t('editor.minigames.hotCold.maxRange')}
                        </label>
                        <input
                          type="number"
                          min={20}
                          value={cfg.maxRangeMeters}
                          onChange={(e) =>
                            patchMinigame(mg.id, (m) => ({
                              ...m,
                              config:
                                m.config.type === 'hotCold'
                                  ? { ...m.config, maxRangeMeters: Number(e.target.value) || 250 }
                                  : m.config,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          {t('editor.minigames.hotCold.triggerRadius')}
                        </label>
                        <input
                          type="number"
                          min={5}
                          value={cfg.triggerRadiusMeters}
                          onChange={(e) =>
                            patchMinigame(mg.id, (m) => ({
                              ...m,
                              config:
                                m.config.type === 'hotCold'
                                  ? {
                                      ...m.config,
                                      triggerRadiusMeters: Number(e.target.value) || 30,
                                    }
                                  : m.config,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                        />
                      </div>
                    </div>
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cfg.soundEnabled !== false}
                        onChange={(e) =>
                          patchMinigame(mg.id, (m) => ({
                            ...m,
                            config:
                              m.config.type === 'hotCold'
                                ? { ...m.config, soundEnabled: e.target.checked }
                                : m.config,
                          }))
                        }
                        className="h-4 w-4 accent-emerald-600"
                      />
                      {t('editor.minigames.hotCold.sound')}
                    </label>
                  </div>
                )}

                {/* UV LIGHT */}
                {cfg.type === 'uvLight' && (
                  <div className="space-y-3 rounded-xl bg-violet-50/60 border border-violet-100 p-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          {t('editor.minigames.uv.image')}
                        </label>
                        <select
                          value={cfg.mediaId || ''}
                          onChange={(e) =>
                            patchMinigame(mg.id, (m) => ({
                              ...m,
                              config:
                                m.config.type === 'uvLight'
                                  ? { ...m.config, mediaId: e.target.value || undefined }
                                  : m.config,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                        >
                          <option value="">{t('common.noneImage')}</option>
                          {images.map((im) => (
                            <option key={im.id} value={im.id}>
                              {im.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          {t('editor.minigames.uv.secretText')}
                        </label>
                        <input
                          type="text"
                          value={cfg.secretText}
                          onChange={(e) =>
                            patchMinigame(mg.id, (m) => ({
                              ...m,
                              config:
                                m.config.type === 'uvLight'
                                  ? { ...m.config, secretText: e.target.value }
                                  : m.config,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          {t('editor.minigames.uv.radius')}
                        </label>
                        <input
                          type="number"
                          min={30}
                          max={150}
                          value={cfg.spotlightRadiusPx ?? 64}
                          onChange={(e) =>
                            patchMinigame(mg.id, (m) => ({
                              ...m,
                              config:
                                m.config.type === 'uvLight'
                                  ? { ...m.config, spotlightRadiusPx: Number(e.target.value) || 64 }
                                  : m.config,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          {t('editor.minigames.uv.verifyCode')}
                        </label>
                        <input
                          type="text"
                          placeholder={t('editor.minigames.uv.verifyPlaceholder')}
                          value={cfg.verifyCode || ''}
                          onChange={(e) =>
                            patchMinigame(mg.id, (m) => ({
                              ...m,
                              config:
                                m.config.type === 'uvLight'
                                  ? { ...m.config, verifyCode: e.target.value }
                                  : m.config,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono uppercase"
                        />
                      </div>
                    </div>
                    <div>
                      <p className="mb-1 text-[11px] text-violet-800">
                        {t('editor.minigames.uv.placeHint', {
                          x: cfg.secretXPercent,
                          y: cfg.secretYPercent,
                        })}
                      </p>
                      <div
                        onClick={(e) =>
                          handleImagePick(e, (x, y) =>
                            patchMinigame(mg.id, (m) => ({
                              ...m,
                              config:
                                m.config.type === 'uvLight'
                                  ? { ...m.config, secretXPercent: x, secretYPercent: y }
                                  : m.config,
                            }))
                          )
                        }
                        className="relative overflow-hidden rounded-xl border border-violet-300 bg-slate-900 cursor-crosshair select-none"
                      >
                        {pickedImage ? (
                          <img
                            src={pickedImage.url}
                            alt={pickedImage.label}
                            draggable={false}
                            className="block w-full max-h-48 object-contain opacity-80"
                          />
                        ) : (
                          <div className="h-36 w-full" />
                        )}
                        <div
                          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded bg-fuchsia-600/85 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white shadow"
                          style={{
                            left: `${cfg.secretXPercent}%`,
                            top: `${cfg.secretYPercent}%`,
                          }}
                        >
                          {cfg.secretText || 'UV'}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* HOTSPOT */}
                {cfg.type === 'hotspot' && (
                  <div className="space-y-3 rounded-xl bg-emerald-50/60 border border-emerald-100 p-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          {t('editor.minigames.hotspot.image')}
                        </label>
                        <select
                          value={cfg.mediaId || ''}
                          onChange={(e) =>
                            patchMinigame(mg.id, (m) => ({
                              ...m,
                              config:
                                m.config.type === 'hotspot'
                                  ? { ...m.config, mediaId: e.target.value || undefined }
                                  : m.config,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                        >
                          <option value="">{t('common.noneImage')}</option>
                          {images.map((im) => (
                            <option key={im.id} value={im.id}>
                              {im.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          {t('editor.minigames.hotspot.radius')}
                        </label>
                        <input
                          type="number"
                          min={4}
                          max={40}
                          value={cfg.radiusPercent}
                          onChange={(e) =>
                            patchMinigame(mg.id, (m) => ({
                              ...m,
                              config:
                                m.config.type === 'hotspot'
                                  ? { ...m.config, radiusPercent: Number(e.target.value) || 12 }
                                  : m.config,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        {t('editor.minigames.hotspot.missMessage')}
                      </label>
                      <input
                        type="text"
                        value={cfg.missMessage || ''}
                        onChange={(e) =>
                          patchMinigame(mg.id, (m) => ({
                            ...m,
                            config:
                              m.config.type === 'hotspot'
                                ? { ...m.config, missMessage: e.target.value }
                                : m.config,
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <p className="mb-1 text-[11px] text-emerald-800">
                        {t('editor.minigames.hotspot.placeHint', {
                          x: cfg.targetXPercent,
                          y: cfg.targetYPercent,
                        })}
                      </p>
                      <div
                        onClick={(e) =>
                          handleImagePick(e, (x, y) =>
                            patchMinigame(mg.id, (m) => ({
                              ...m,
                              config:
                                m.config.type === 'hotspot'
                                  ? { ...m.config, targetXPercent: x, targetYPercent: y }
                                  : m.config,
                            }))
                          )
                        }
                        className="relative overflow-hidden rounded-xl border border-emerald-300 bg-slate-900 cursor-crosshair select-none"
                      >
                        {pickedImage ? (
                          <img
                            src={pickedImage.url}
                            alt={pickedImage.label}
                            draggable={false}
                            className="block w-full max-h-48 object-contain"
                          />
                        ) : (
                          <div className="h-36 w-full" />
                        )}
                        <div
                          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-emerald-400 bg-emerald-400/25"
                          style={{
                            left: `${cfg.targetXPercent}%`,
                            top: `${cfg.targetYPercent}%`,
                            width: `${cfg.radiusPercent * 2}%`,
                            aspectRatio: '1 / 1',
                          }}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* MORSE */}
                {cfg.type === 'morse' && (
                  <div className="space-y-3 rounded-xl bg-sky-50/60 border border-sky-100 p-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          {t('editor.minigames.morse.text')}
                        </label>
                        <input
                          type="text"
                          value={cfg.morseText}
                          onChange={(e) =>
                            patchMinigame(mg.id, (m) => ({
                              ...m,
                              config:
                                m.config.type === 'morse'
                                  ? { ...m.config, morseText: e.target.value.toUpperCase() }
                                  : m.config,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono uppercase"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          {t('editor.minigames.morse.expected')}
                        </label>
                        <input
                          type="text"
                          placeholder={t('editor.minigames.morse.expectedPlaceholder')}
                          value={cfg.expectedAnswer || ''}
                          onChange={(e) =>
                            patchMinigame(mg.id, (m) => ({
                              ...m,
                              config:
                                m.config.type === 'morse'
                                  ? { ...m.config, expectedAnswer: e.target.value }
                                  : m.config,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm uppercase"
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          {t('editor.minigames.morse.unitMs')}
                        </label>
                        <input
                          type="number"
                          min={60}
                          max={500}
                          step={20}
                          value={cfg.unitMs ?? 180}
                          onChange={(e) =>
                            patchMinigame(mg.id, (m) => ({
                              ...m,
                              config:
                                m.config.type === 'morse'
                                  ? { ...m.config, unitMs: Number(e.target.value) || 180 }
                                  : m.config,
                            }))
                          }
                          className="w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                        />
                      </div>
                      <label className="mt-4 inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(cfg.showCheatSheet)}
                          onChange={(e) =>
                            patchMinigame(mg.id, (m) => ({
                              ...m,
                              config:
                                m.config.type === 'morse'
                                  ? { ...m.config, showCheatSheet: e.target.checked }
                                  : m.config,
                            }))
                          }
                          className="h-4 w-4 accent-emerald-600"
                        />
                        {t('editor.minigames.morse.cheatSheet')}
                      </label>
                    </div>
                    <div className="rounded-lg bg-white border border-sky-200 px-3 py-2 text-xs">
                      <span className="font-semibold text-slate-600">
                        {t('editor.minigames.morse.preview')}{' '}
                      </span>
                      <span className="font-mono font-bold tracking-wider text-sky-700">
                        {encodeToMorse(cfg.morseText) || '—'}
                      </span>
                    </div>
                  </div>
                )}

                {/* COMPASS */}
                {cfg.type === 'compass' && (
                  <div className="space-y-3 rounded-xl bg-teal-50/60 border border-teal-100 p-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          {t('editor.minigames.compass.bearing')}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={359}
                          value={cfg.targetBearingDeg}
                          onChange={(e) =>
                            patchMinigame(mg.id, (m) => ({
                              ...m,
                              config:
                                m.config.type === 'compass'
                                  ? {
                                      ...m.config,
                                      targetBearingDeg:
                                        ((Number(e.target.value) || 0) % 360 + 360) % 360,
                                    }
                                  : m.config,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          {t('editor.minigames.compass.tolerance')}
                        </label>
                        <input
                          type="number"
                          min={5}
                          max={90}
                          value={cfg.toleranceDeg}
                          onChange={(e) =>
                            patchMinigame(mg.id, (m) => ({
                              ...m,
                              config:
                                m.config.type === 'compass'
                                  ? { ...m.config, toleranceDeg: Number(e.target.value) || 20 }
                                  : m.config,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          {t('editor.minigames.compass.holdSeconds')}
                        </label>
                        <input
                          type="number"
                          min={0.5}
                          max={10}
                          step={0.5}
                          value={cfg.holdSeconds ?? 2}
                          onChange={(e) =>
                            patchMinigame(mg.id, (m) => ({
                              ...m,
                              config:
                                m.config.type === 'compass'
                                  ? { ...m.config, holdSeconds: Number(e.target.value) || 2 }
                                  : m.config,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        {t('editor.minigames.lock.hint')}
                      </label>
                      <input
                        type="text"
                        value={cfg.hint || ''}
                        onChange={(e) =>
                          patchMinigame(mg.id, (m) => ({
                            ...m,
                            config:
                              m.config.type === 'compass'
                                ? { ...m.config, hint: e.target.value }
                                : m.config,
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                      />
                    </div>
                  </div>
                )}

                {/* SHAKE */}
                {cfg.type === 'shake' && (
                  <div className="space-y-3 rounded-xl bg-orange-50/60 border border-orange-100 p-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          {t('editor.minigames.shake.target')}
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={30}
                          value={cfg.targetShakes}
                          onChange={(e) =>
                            patchMinigame(mg.id, (m) => ({
                              ...m,
                              config:
                                m.config.type === 'shake'
                                  ? { ...m.config, targetShakes: Number(e.target.value) || 5 }
                                  : m.config,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          {t('editor.minigames.shake.sensitivity')}
                        </label>
                        <input
                          type="number"
                          min={6}
                          max={35}
                          value={cfg.sensitivity ?? 15}
                          onChange={(e) =>
                            patchMinigame(mg.id, (m) => ({
                              ...m,
                              config:
                                m.config.type === 'shake'
                                  ? { ...m.config, sensitivity: Number(e.target.value) || 15 }
                                  : m.config,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        {t('editor.minigames.lock.hint')}
                      </label>
                      <input
                        type="text"
                        value={cfg.hint || ''}
                        onChange={(e) =>
                          patchMinigame(mg.id, (m) => ({
                            ...m,
                            config:
                              m.config.type === 'shake'
                                ? { ...m.config, hint: e.target.value }
                                : m.config,
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                      />
                    </div>
                  </div>
                )}

                {/* RADIO */}
                {cfg.type === 'radio' && (
                  <div className="space-y-3 rounded-xl bg-cyan-50/60 border border-cyan-100 p-3">
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          {t('editor.minigames.radio.minFreq')}
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          value={cfg.minFreqMhz}
                          onChange={(e) =>
                            patchMinigame(mg.id, (m) => ({
                              ...m,
                              config:
                                m.config.type === 'radio'
                                  ? { ...m.config, minFreqMhz: Number(e.target.value) || 87.5 }
                                  : m.config,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          {t('editor.minigames.radio.maxFreq')}
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          value={cfg.maxFreqMhz}
                          onChange={(e) =>
                            patchMinigame(mg.id, (m) => ({
                              ...m,
                              config:
                                m.config.type === 'radio'
                                  ? { ...m.config, maxFreqMhz: Number(e.target.value) || 108.0 }
                                  : m.config,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          {t('editor.minigames.radio.targetFreq')}
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          value={cfg.targetFreqMhz}
                          onChange={(e) =>
                            patchMinigame(mg.id, (m) => ({
                              ...m,
                              config:
                                m.config.type === 'radio'
                                  ? { ...m.config, targetFreqMhz: Number(e.target.value) || 104.7 }
                                  : m.config,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          {t('editor.minigames.radio.tolerance')}
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          min="0.1"
                          value={cfg.toleranceMhz}
                          onChange={(e) =>
                            patchMinigame(mg.id, (m) => ({
                              ...m,
                              config:
                                m.config.type === 'radio'
                                  ? {
                                      ...m.config,
                                      toleranceMhz: Math.max(0.1, Number(e.target.value) || 0.2),
                                    }
                                  : m.config,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        {t('editor.minigames.radio.transmission')}
                      </label>
                      <textarea
                        rows={2}
                        value={cfg.transmissionText}
                        onChange={(e) =>
                          patchMinigame(mg.id, (m) => ({
                            ...m,
                            config:
                              m.config.type === 'radio'
                                ? { ...m.config, transmissionText: e.target.value }
                                : m.config,
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                      />
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          {t('editor.minigames.radio.verifyCode')}
                        </label>
                        <input
                          type="text"
                          value={cfg.verifyCode || ''}
                          onChange={(e) =>
                            patchMinigame(mg.id, (m) => ({
                              ...m,
                              config:
                                m.config.type === 'radio'
                                  ? { ...m.config, verifyCode: e.target.value }
                                  : m.config,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          {t('editor.minigames.lock.hint')}
                        </label>
                        <input
                          type="text"
                          value={cfg.hint || ''}
                          onChange={(e) =>
                            patchMinigame(mg.id, (m) => ({
                              ...m,
                              config:
                                m.config.type === 'radio'
                                  ? { ...m.config, hint: e.target.value }
                                  : m.config,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* CIPHER */}
                {cfg.type === 'cipher' && (
                  <div className="space-y-3 rounded-xl bg-violet-50/60 border border-violet-100 p-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          {t('editor.minigames.cipher.plaintext')}
                        </label>
                        <input
                          type="text"
                          value={cfg.plaintext}
                          onChange={(e) =>
                            patchMinigame(mg.id, (m) => ({
                              ...m,
                              config:
                                m.config.type === 'cipher'
                                  ? { ...m.config, plaintext: e.target.value }
                                  : m.config,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono uppercase"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          {t('editor.minigames.cipher.shift')} (1–25)
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={25}
                          value={cfg.shift}
                          onChange={(e) =>
                            patchMinigame(mg.id, (m) => ({
                              ...m,
                              config:
                                m.config.type === 'cipher'
                                  ? {
                                      ...m.config,
                                      shift: Math.max(1, Math.min(25, Number(e.target.value) || 1)),
                                    }
                                  : m.config,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono"
                        />
                      </div>
                    </div>
                    <div className="rounded-lg border border-violet-200 bg-white px-3 py-2 text-xs font-mono text-violet-900">
                      {t('editor.minigames.cipher.preview')}:{' '}
                      <strong>{caesarShift(cfg.plaintext, cfg.shift)}</strong>
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          {t('editor.minigames.cipher.expectedAnswer')}
                        </label>
                        <input
                          type="text"
                          value={cfg.expectedAnswer || ''}
                          onChange={(e) =>
                            patchMinigame(mg.id, (m) => ({
                              ...m,
                              config:
                                m.config.type === 'cipher'
                                  ? { ...m.config, expectedAnswer: e.target.value }
                                  : m.config,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          {t('editor.minigames.lock.hint')}
                        </label>
                        <input
                          type="text"
                          value={cfg.hint || ''}
                          onChange={(e) =>
                            patchMinigame(mg.id, (m) => ({
                              ...m,
                              config:
                                m.config.type === 'cipher'
                                  ? { ...m.config, hint: e.target.value }
                                  : m.config,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                        />
                      </div>
                    </div>
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cfg.showLiveDecode !== false}
                        onChange={(e) =>
                          patchMinigame(mg.id, (m) => ({
                            ...m,
                            config:
                              m.config.type === 'cipher'
                                ? { ...m.config, showLiveDecode: e.target.checked }
                                : m.config,
                          }))
                        }
                        className="h-4 w-4 accent-violet-600"
                      />
                      <span>{t('editor.minigames.cipher.showLiveDecode')}</span>
                    </label>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
