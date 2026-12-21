import { Plus, Trash2 } from 'lucide-react';
import {
  generateId,
  type CommandDef,
  type GameDefinition,
  type GameItem,
  type ItemLocation,
} from '../../engine/schema';
import { useI18n } from '../../i18n/I18nContext';

interface ItemsTabProps {
  game: GameDefinition;
  updateGame: (updater: (prev: GameDefinition) => GameDefinition) => void;
}

export function ItemsTab({ game, updateGame }: ItemsTabProps) {
  const { t } = useI18n();
  const images = game.media.filter((m) => m.kind === 'image');

  const addItem = () => {
    const newItem: GameItem = {
      id: generateId('item'),
      name: t('items.newName', { n: game.items.length + 1 }),
      description: '',
      location: game.zones[0]
        ? { type: 'zone', zoneId: game.zones[0].id }
        : { type: 'hidden' },
      visible: true,
      commands: [{ id: generateId('cmd'), label: t('items.cmdTake'), enabled: true }],
    };
    updateGame((g) => ({ ...g, items: [...g.items, newItem] }));
  };

  const patchItem = (itemId: string, updater: (item: GameItem) => GameItem) => {
    updateGame((g) => ({
      ...g,
      items: g.items.map((item) => (item.id === itemId ? updater(item) : item)),
    }));
  };

  const addCommand = (itemId: string) => {
    const cmd: CommandDef = {
      id: generateId('cmd'),
      label: t('items.cmdUse'),
      enabled: true,
    };
    patchItem(itemId, (item) => ({ ...item, commands: [...item.commands, cmd] }));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">{t('items.title')}</h2>
          <p className="text-xs text-slate-500">{t('items.subtitle')}</p>
        </div>
        <button
          type="button"
          onClick={addItem}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" /> {t('items.add')}
        </button>
      </div>

      {game.items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          {t('items.empty')}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {game.items.map((item) => (
            <div
              key={item.id}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <input
                  type="text"
                  value={item.name}
                  onChange={(e) => patchItem(item.id, (it) => ({ ...it, name: e.target.value }))}
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold"
                />
                <button
                  type="button"
                  onClick={() =>
                    updateGame((g) => ({
                      ...g,
                      items: g.items.filter((it) => it.id !== item.id),
                    }))
                  }
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <textarea
                rows={2}
                placeholder={t('items.descPlaceholder')}
                value={item.description}
                onChange={(e) =>
                  patchItem(item.id, (it) => ({ ...it, description: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {t('items.location')}
                  </label>
                  <select
                    value={item.location.type}
                    onChange={(e) => {
                      const type = e.target.value as ItemLocation['type'];
                      let location: ItemLocation = { type: 'hidden' };
                      if (type === 'inventory') {
                        location = { type: 'inventory' };
                      } else if (type === 'zone') {
                        location = { type: 'zone', zoneId: game.zones[0]?.id ?? '' };
                      } else if (type === 'character') {
                        location = { type: 'character', characterId: game.characters[0]?.id ?? '' };
                      }
                      patchItem(item.id, (it) => ({ ...it, location }));
                    }}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                  >
                    <option value="hidden">{t('items.locHidden')}</option>
                    <option value="inventory">{t('items.locInventory')}</option>
                    <option value="zone">{t('items.locZone')}</option>
                    <option value="character">{t('items.locCharacter')}</option>
                  </select>
                </div>

                {item.location.type === 'zone' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      {t('common.zone')}
                    </label>
                    <select
                      value={item.location.zoneId}
                      onChange={(e) =>
                        patchItem(item.id, (it) => ({
                          ...it,
                          location: { type: 'zone', zoneId: e.target.value },
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                    >
                      <option value="">{t('items.selectZone')}</option>
                      {game.zones.map((z) => (
                        <option key={z.id} value={z.id}>
                          {z.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {item.location.type === 'character' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      {t('common.character')}
                    </label>
                    <select
                      value={item.location.characterId}
                      onChange={(e) =>
                        patchItem(item.id, (it) => ({
                          ...it,
                          location: { type: 'character', characterId: e.target.value },
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                    >
                      <option value="">{t('items.selectCharacter')}</option>
                      {game.characters.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2 items-end">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {t('items.imageOptional')}
                  </label>
                  <select
                    value={item.mediaId || ''}
                    onChange={(e) =>
                      patchItem(item.id, (it) => ({
                        ...it,
                        mediaId: e.target.value || undefined,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                  >
                    <option value="">{t('common.noneImage')}</option>
                    {images.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
                <label className="flex items-center gap-2 text-sm pb-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={item.visible}
                    onChange={(e) =>
                      patchItem(item.id, (it) => ({ ...it, visible: e.target.checked }))
                    }
                    className="h-4 w-4 accent-emerald-600"
                  />
                  {t('items.initialVisible')}
                </label>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-600">
                    {t('items.commands', { count: item.commands.length })}
                  </span>
                  <button
                    type="button"
                    onClick={() => addCommand(item.id)}
                    className="text-xs font-semibold text-emerald-700 hover:underline"
                  >
                    {t('items.addCommand')}
                  </button>
                </div>
                {item.commands.length === 0 ? (
                  <p className="text-xs text-slate-500">{t('items.noCommands')}</p>
                ) : (
                  item.commands.map((cmd) => (
                    <div
                      key={cmd.id}
                      className="flex flex-wrap items-center gap-2 rounded-lg bg-white border border-slate-200 p-2"
                    >
                      <input
                        type="text"
                        value={cmd.label}
                        onChange={(e) =>
                          patchItem(item.id, (it) => ({
                            ...it,
                            commands: it.commands.map((c) =>
                              c.id === cmd.id ? { ...c, label: e.target.value } : c
                            ),
                          }))
                        }
                        className="flex-1 min-w-[120px] rounded border border-slate-300 px-2 py-1 text-xs font-medium"
                      />
                      <label className="inline-flex items-center gap-1 text-[11px] text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(cmd.requiresTargetItem)}
                          onChange={(e) =>
                            patchItem(item.id, (it) => ({
                              ...it,
                              commands: it.commands.map((c) =>
                                c.id === cmd.id
                                  ? { ...c, requiresTargetItem: e.target.checked }
                                  : c
                              ),
                            }))
                          }
                          className="accent-emerald-600"
                        />
                        {t('items.requiresTarget')}
                      </label>
                      <label className="inline-flex items-center gap-1 text-[11px] text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={cmd.enabled}
                          onChange={(e) =>
                            patchItem(item.id, (it) => ({
                              ...it,
                              commands: it.commands.map((c) =>
                                c.id === cmd.id ? { ...c, enabled: e.target.checked } : c
                              ),
                            }))
                          }
                          className="accent-emerald-600"
                        />
                        {t('common.active')}
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          patchItem(item.id, (it) => ({
                            ...it,
                            commands: it.commands.filter((c) => c.id !== cmd.id),
                          }))
                        }
                        className="text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
