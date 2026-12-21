import { Plus, Trash2 } from 'lucide-react';
import { generateId, type GameDefinition, type InputDef } from '../../engine/schema';
import { useI18n } from '../../i18n/I18nContext';

interface InputsTabProps {
  game: GameDefinition;
  updateGame: (updater: (prev: GameDefinition) => GameDefinition) => void;
}

export function InputsTab({ game, updateGame }: InputsTabProps) {
  const { t } = useI18n();
  const images = game.media.filter((m) => m.kind === 'image');

  const addInput = () => {
    const inp: InputDef = {
      id: generateId('inp'),
      name: t('inputs.newName', { n: game.inputs.length + 1 }),
      prompt: t('inputs.defaultPrompt'),
      inputType: 'choice',
      choices: [t('inputs.defaultOption', { n: 1 }), t('inputs.defaultOption', { n: 2 })],
      caseSensitive: false,
    };
    updateGame((g) => ({ ...g, inputs: [...g.inputs, inp] }));
  };

  const patchInput = (inputId: string, updater: (inp: InputDef) => InputDef) => {
    updateGame((g) => ({
      ...g,
      inputs: g.inputs.map((inp) => (inp.id === inputId ? updater(inp) : inp)),
    }));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">{t('inputs.title')}</h2>
          <p className="text-xs text-slate-500">{t('inputs.subtitle')}</p>
        </div>
        <button
          type="button"
          onClick={addInput}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" /> {t('inputs.add')}
        </button>
      </div>

      {game.inputs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          {t('inputs.empty')}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {game.inputs.map((inp) => (
            <div
              key={inp.id}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <input
                  type="text"
                  value={inp.name}
                  onChange={(e) => patchInput(inp.id, (i) => ({ ...i, name: e.target.value }))}
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold"
                />
                <button
                  type="button"
                  onClick={() =>
                    updateGame((g) => ({
                      ...g,
                      inputs: g.inputs.filter((i) => i.id !== inp.id),
                    }))
                  }
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {t('inputs.promptLabel')}
                </label>
                <textarea
                  rows={2}
                  value={inp.prompt}
                  onChange={(e) => patchInput(inp.id, (i) => ({ ...i, prompt: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {t('inputs.typeLabel')}
                  </label>
                  <select
                    value={inp.inputType}
                    onChange={(e) =>
                      patchInput(inp.id, (i) => ({
                        ...i,
                        inputType: e.target.value as 'text' | 'choice',
                        choices:
                          e.target.value === 'choice' && i.choices.length === 0
                            ? [
                                t('inputs.defaultOption', { n: 1 }),
                                t('inputs.defaultOption', { n: 2 }),
                              ]
                            : i.choices,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                  >
                    <option value="choice">{t('inputs.typeChoice')}</option>
                    <option value="text">{t('inputs.typeText')}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {t('items.imageOptional')}
                  </label>
                  <select
                    value={inp.mediaId || ''}
                    onChange={(e) =>
                      patchInput(inp.id, (i) => ({
                        ...i,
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
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {t('inputs.targetVariable')}
                </label>
                <select
                  value={inp.targetVariableId || ''}
                  onChange={(e) =>
                    patchInput(inp.id, (i) => ({
                      ...i,
                      targetVariableId: e.target.value || undefined,
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                >
                  <option value="">{t('inputs.doNotStore')}</option>
                  {game.variables.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} ({v.type})
                    </option>
                  ))}
                </select>
              </div>

              {inp.inputType === 'text' && (
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(inp.caseSensitive)}
                    onChange={(e) =>
                      patchInput(inp.id, (i) => ({ ...i, caseSensitive: e.target.checked }))
                    }
                    className="h-4 w-4 accent-emerald-600"
                  />
                  {t('inputs.caseSensitive')}
                </label>
              )}

              {inp.inputType === 'choice' && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wide text-slate-600">
                      {t('inputs.choices', { count: inp.choices.length })}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        patchInput(inp.id, (i) => ({
                          ...i,
                          choices: [
                            ...i.choices,
                            t('inputs.defaultOption', { n: i.choices.length + 1 }),
                          ],
                        }))
                      }
                      className="text-xs font-semibold text-emerald-700 hover:underline"
                    >
                      {t('inputs.addChoice')}
                    </button>
                  </div>
                  {inp.choices.map((choice, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={choice}
                        onChange={(e) =>
                          patchInput(inp.id, (i) => ({
                            ...i,
                            choices: i.choices.map((c, j) => (j === idx ? e.target.value : c)),
                          }))
                        }
                        className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          patchInput(inp.id, (i) => ({
                            ...i,
                            choices: i.choices.filter((_, j) => j !== idx),
                          }))
                        }
                        className="text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
