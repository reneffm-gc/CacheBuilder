import { Plus, Trash2 } from 'lucide-react';
import {
  generateId,
  type CommandDef,
  type GameCharacter,
  type GameDefinition,
} from '../../engine/schema';

interface CharactersTabProps {
  game: GameDefinition;
  updateGame: (updater: (prev: GameDefinition) => GameDefinition) => void;
}

export function CharactersTab({ game, updateGame }: CharactersTabProps) {
  const images = game.media.filter((m) => m.kind === 'image');

  const addCharacter = () => {
    const char: GameCharacter = {
      id: generateId('char'),
      name: `Neuer Charakter ${game.characters.length + 1}`,
      description: '',
      zoneId: game.zones[0]?.id,
      visible: true,
      commands: [
        { id: generateId('cmd'), label: 'Ansprechen', enabled: true },
      ],
    };
    updateGame((g) => ({ ...g, characters: [...g.characters, char] }));
  };

  const patchChar = (charId: string, updater: (c: GameCharacter) => GameCharacter) => {
    updateGame((g) => ({
      ...g,
      characters: g.characters.map((c) => (c.id === charId ? updater(c) : c)),
    }));
  };

  const addCommand = (charId: string) => {
    const cmd: CommandDef = {
      id: generateId('cmd'),
      label: 'Befehl',
      enabled: true,
    };
    patchChar(charId, (c) => ({ ...c, commands: [...c.commands, cmd] }));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">Charaktere</h2>
          <p className="text-xs text-slate-500">
            Figuren in Zonen mit Porträt, Beschreibung und eigenen Interaktions-Befehlen.
          </p>
        </div>
        <button
          type="button"
          onClick={addCharacter}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" /> Charakter anlegen
        </button>
      </div>

      {game.characters.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          Noch keine Charaktere angelegt (z. B. Alter Förster, Wächter, Schatzmeister).
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {game.characters.map((char) => (
            <div
              key={char.id}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <input
                  type="text"
                  value={char.name}
                  onChange={(e) => patchChar(char.id, (c) => ({ ...c, name: e.target.value }))}
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold"
                />
                <button
                  type="button"
                  onClick={() =>
                    updateGame((g) => ({
                      ...g,
                      characters: g.characters.filter((c) => c.id !== char.id),
                    }))
                  }
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <textarea
                rows={2}
                placeholder="Beschreibung der Figur…"
                value={char.description}
                onChange={(e) =>
                  patchChar(char.id, (c) => ({ ...c, description: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Start-Zone
                  </label>
                  <select
                    value={char.zoneId || ''}
                    onChange={(e) =>
                      patchChar(char.id, (c) => ({
                        ...c,
                        zoneId: e.target.value || undefined,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                  >
                    <option value="">— Nirgends / Versteckt —</option>
                    {game.zones.map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Porträt (optional)
                  </label>
                  <select
                    value={char.mediaId || ''}
                    onChange={(e) =>
                      patchChar(char.id, (c) => ({
                        ...c,
                        mediaId: e.target.value || undefined,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                  >
                    <option value="">— Kein Bild —</option>
                    {images.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={char.visible}
                  onChange={(e) =>
                    patchChar(char.id, (c) => ({ ...c, visible: e.target.checked }))
                  }
                  className="h-4 w-4 accent-emerald-600"
                />
                Initial sichtbar
              </label>

              {/* Befehle */}
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-600">
                    Befehle ({char.commands.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => addCommand(char.id)}
                    className="text-xs font-semibold text-emerald-700 hover:underline"
                  >
                    + Befehl
                  </button>
                </div>
                {char.commands.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Keine Befehle. Füge z. B. „Ansprechen“ oder „Gegenstand geben“ hinzu.
                  </p>
                ) : (
                  char.commands.map((cmd) => (
                    <div
                      key={cmd.id}
                      className="flex flex-wrap items-center gap-2 rounded-lg bg-white border border-slate-200 p-2"
                    >
                      <input
                        type="text"
                        value={cmd.label}
                        onChange={(e) =>
                          patchChar(char.id, (c) => ({
                            ...c,
                            commands: c.commands.map((item) =>
                              item.id === cmd.id ? { ...item, label: e.target.value } : item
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
                            patchChar(char.id, (c) => ({
                              ...c,
                              commands: c.commands.map((item) =>
                                item.id === cmd.id
                                  ? { ...item, requiresTargetItem: e.target.checked }
                                  : item
                              ),
                            }))
                          }
                          className="accent-emerald-600"
                        />
                        mit Ziel-Item
                      </label>
                      <label className="inline-flex items-center gap-1 text-[11px] text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={cmd.enabled}
                          onChange={(e) =>
                            patchChar(char.id, (c) => ({
                              ...c,
                              commands: c.commands.map((item) =>
                                item.id === cmd.id
                                  ? { ...item, enabled: e.target.checked }
                                  : item
                              ),
                            }))
                          }
                          className="accent-emerald-600"
                        />
                        aktiv
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          patchChar(char.id, (c) => ({
                            ...c,
                            commands: c.commands.filter((item) => item.id !== cmd.id),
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
