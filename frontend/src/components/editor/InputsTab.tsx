import { useState } from 'react';
import { MessageSquare, Plus, Trash2 } from 'lucide-react';
import {
  generateId,
  type DialogChoiceDef,
  type DialogDef,
  type DialogNodeDef,
  type GameDefinition,
  type InputDef,
} from '../../engine/schema';
import { useI18n } from '../../i18n/I18nContext';

interface InputsTabProps {
  game: GameDefinition;
  updateGame: (updater: (prev: GameDefinition) => GameDefinition) => void;
}

export function InputsTab({ game, updateGame }: InputsTabProps) {
  const { t } = useI18n();
  const [subTab, setSubTab] = useState<'inputs' | 'dialogs'>('inputs');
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

  const addDialog = () => {
    const firstNodeId = generateId('node');
    const dlg: DialogDef = {
      id: generateId('dlg'),
      name: t('dialogs.newName', { n: game.dialogs.length + 1 }),
      startNodeId: firstNodeId,
      nodes: [
        {
          id: firstNodeId,
          speaker: '',
          text: t('dialogs.defaultNodeText'),
          choices: [{ id: generateId('ch'), label: t('dialogs.defaultChoice') }],
        },
      ],
    };
    updateGame((g) => ({ ...g, dialogs: [...g.dialogs, dlg] }));
  };

  const patchDialog = (dialogId: string, updater: (d: DialogDef) => DialogDef) => {
    updateGame((g) => ({
      ...g,
      dialogs: g.dialogs.map((d) => (d.id === dialogId ? updater(d) : d)),
    }));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setSubTab('inputs')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              subTab === 'inputs' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t('inputs.subInputs')} ({game.inputs.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('dialogs')}
            className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold ${
              subTab === 'dialogs'
                ? 'bg-fuchsia-600 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            {t('inputs.subDialogs')} ({game.dialogs.length})
          </button>
        </div>

        <button
          type="button"
          onClick={subTab === 'inputs' ? addInput : addDialog}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" />
          {subTab === 'inputs' ? t('inputs.add') : t('dialogs.add')}
        </button>
      </div>

      {subTab === 'dialogs' && (
        <div className="space-y-4">
          <p className="text-xs text-slate-500">{t('dialogs.subtitle')}</p>
          {game.dialogs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              {t('dialogs.empty')}
            </div>
          ) : (
            game.dialogs.map((dlg) => (
              <div
                key={dlg.id}
                className="space-y-3 rounded-2xl border border-fuchsia-200 bg-white p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={dlg.name}
                    onChange={(e) => patchDialog(dlg.id, (d) => ({ ...d, name: e.target.value }))}
                    className="flex-1 min-w-[180px] rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold"
                  />
                  <select
                    value={dlg.startNodeId}
                    onChange={(e) =>
                      patchDialog(dlg.id, (d) => ({ ...d, startNodeId: e.target.value }))
                    }
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  >
                    {dlg.nodes.map((n, i) => (
                      <option key={n.id} value={n.id}>
                        {t('dialogs.startNode', { n: i + 1 })}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const newNode: DialogNodeDef = {
                        id: generateId('node'),
                        speaker: '',
                        text: '',
                        choices: [{ id: generateId('ch'), label: t('dialogs.defaultChoice') }],
                      };
                      patchDialog(dlg.id, (d) => ({ ...d, nodes: [...d.nodes, newNode] }));
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-fuchsia-50 border border-fuchsia-200 px-2.5 py-1.5 text-xs font-semibold text-fuchsia-700 hover:bg-fuchsia-100"
                  >
                    <Plus className="h-3.5 w-3.5" /> {t('dialogs.addNode')}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateGame((g) => ({
                        ...g,
                        dialogs: g.dialogs.filter((d) => d.id !== dlg.id),
                      }))
                    }
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="space-y-3">
                  {dlg.nodes.map((node, nIdx) => (
                    <div
                      key={node.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-fuchsia-600 px-2 py-0.5 text-[10px] font-bold text-white">
                          #{nIdx + 1}
                        </span>
                        <input
                          type="text"
                          placeholder={t('dialogs.speakerPlaceholder')}
                          value={node.speaker || ''}
                          onChange={(e) =>
                            patchDialog(dlg.id, (d) => ({
                              ...d,
                              nodes: d.nodes.map((nd) =>
                                nd.id === node.id ? { ...nd, speaker: e.target.value } : nd
                              ),
                            }))
                          }
                          className="w-44 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                        />
                        <select
                          value={node.mediaId || ''}
                          onChange={(e) =>
                            patchDialog(dlg.id, (d) => ({
                              ...d,
                              nodes: d.nodes.map((nd) =>
                                nd.id === node.id
                                  ? { ...nd, mediaId: e.target.value || undefined }
                                  : nd
                              ),
                            }))
                          }
                          className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                        >
                          <option value="">{t('common.noneImage')}</option>
                          {images.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                        {dlg.nodes.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              patchDialog(dlg.id, (d) => {
                                const nodes = d.nodes.filter((nd) => nd.id !== node.id);
                                return {
                                  ...d,
                                  startNodeId:
                                    d.startNodeId === node.id ? nodes[0].id : d.startNodeId,
                                  nodes,
                                };
                              })
                            }
                            className="ml-auto text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      <textarea
                        rows={2}
                        placeholder={t('dialogs.textPlaceholder')}
                        value={node.text}
                        onChange={(e) =>
                          patchDialog(dlg.id, (d) => ({
                            ...d,
                            nodes: d.nodes.map((nd) =>
                              nd.id === node.id ? { ...nd, text: e.target.value } : nd
                            ),
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-slate-600">
                            {t('dialogs.choicesTitle')}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const newChoice: DialogChoiceDef = {
                                id: generateId('ch'),
                                label: t('dialogs.defaultChoice'),
                              };
                              patchDialog(dlg.id, (d) => ({
                                ...d,
                                nodes: d.nodes.map((nd) =>
                                  nd.id === node.id
                                    ? { ...nd, choices: [...nd.choices, newChoice] }
                                    : nd
                                ),
                              }));
                            }}
                            className="text-[11px] font-semibold text-fuchsia-700 hover:underline"
                          >
                            {t('dialogs.addChoice')}
                          </button>
                        </div>

                        {node.choices.map((ch) => (
                          <div key={ch.id} className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={ch.label}
                              onChange={(e) =>
                                patchDialog(dlg.id, (d) => ({
                                  ...d,
                                  nodes: d.nodes.map((nd) =>
                                    nd.id === node.id
                                      ? {
                                          ...nd,
                                          choices: nd.choices.map((c) =>
                                            c.id === ch.id ? { ...c, label: e.target.value } : c
                                          ),
                                        }
                                      : nd
                                  ),
                                }))
                              }
                              className="flex-1 min-w-[140px] rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                            />
                            <select
                              value={ch.nextNodeId || ''}
                              onChange={(e) =>
                                patchDialog(dlg.id, (d) => ({
                                  ...d,
                                  nodes: d.nodes.map((nd) =>
                                    nd.id === node.id
                                      ? {
                                          ...nd,
                                          choices: nd.choices.map((c) =>
                                            c.id === ch.id
                                              ? {
                                                  ...c,
                                                  nextNodeId: e.target.value || undefined,
                                                }
                                              : c
                                          ),
                                        }
                                      : nd
                                  ),
                                }))
                              }
                              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                            >
                              <option value="">{t('dialogs.endDialog')}</option>
                              {dlg.nodes.map((target, tIdx) => (
                                <option key={target.id} value={target.id}>
                                  → #{tIdx + 1}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() =>
                                patchDialog(dlg.id, (d) => ({
                                  ...d,
                                  nodes: d.nodes.map((nd) =>
                                    nd.id === node.id
                                      ? {
                                          ...nd,
                                          choices: nd.choices.filter((c) => c.id !== ch.id),
                                        }
                                      : nd
                                  ),
                                }))
                              }
                              className="text-slate-400 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {subTab === 'inputs' && (
        <>
          <div>
            <h2 className="text-base font-bold text-slate-900">{t('inputs.title')}</h2>
            <p className="text-xs text-slate-500">{t('inputs.subtitle')}</p>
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
        </>
      )}
    </div>
  );
}
