import { Plus, Trash2 } from 'lucide-react';
import {
  generateId,
  type ActionDef,
  type ComparisonOperator,
  type ConditionDef,
  type GameDefinition,
  type GameRule,
  type ItemLocation,
  type TaskStatus,
  type TriggerDef,
  type VariableDef,
  type VariableValue,
} from '../../engine/schema';

interface RulesTabProps {
  game: GameDefinition;
  updateGame: (updater: (prev: GameDefinition) => GameDefinition) => void;
}

const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  inactive: 'Inaktiv',
  active: 'Aktiv',
  completed: 'Erledigt',
  failed: 'Fehlgeschlagen',
};

export function RulesTab({ game, updateGame }: RulesTabProps) {
  const images = game.media.filter((m) => m.kind === 'image');
  const audios = game.media.filter((m) => m.kind === 'audio');
  const entities = [
    ...game.items.map((i) => ({ id: i.id, label: `[Item] ${i.name}`, commands: i.commands })),
    ...game.characters.map((c) => ({
      id: c.id,
      label: `[Charakter] ${c.name}`,
      commands: c.commands,
    })),
  ];

  const addRule = () => {
    const newRule: GameRule = {
      id: generateId('rule'),
      name: `Neue Regel ${game.rules.length + 1}`,
      enabled: true,
      once: true,
      trigger: { type: 'onGameStart' },
      conditionMode: 'all',
      conditions: [],
      actions: [{ type: 'showMessage', title: 'Hinweis', text: 'Hier steht deine Nachricht.' }],
    };
    updateGame((g) => ({ ...g, rules: [...g.rules, newRule] }));
  };

  const patchRule = (ruleId: string, updater: (r: GameRule) => GameRule) => {
    updateGame((g) => ({
      ...g,
      rules: g.rules.map((r) => (r.id === ruleId ? updater(r) : r)),
    }));
  };

  const changeTriggerType = (ruleId: string, type: TriggerDef['type']) => {
    let trigger: TriggerDef = { type: 'onGameStart' };
    switch (type) {
      case 'onZoneEnter':
        trigger = { type: 'onZoneEnter', zoneId: game.zones[0]?.id ?? '' };
        break;
      case 'onZoneExit':
        trigger = { type: 'onZoneExit', zoneId: game.zones[0]?.id ?? '' };
        break;
      case 'onQrScan':
        trigger = { type: 'onQrScan', qrCodeId: game.qrCodes[0]?.id ?? '' };
        break;
      case 'onCommand': {
        const firstEntity = entities[0];
        trigger = {
          type: 'onCommand',
          entityId: firstEntity?.id ?? '',
          commandId: firstEntity?.commands[0]?.id ?? '',
        };
        break;
      }
      case 'onInputAnswer':
        trigger = {
          type: 'onInputAnswer',
          inputId: game.inputs[0]?.id ?? '',
          matchMode: 'equals',
          expectedAnswer: game.inputs[0]?.choices[0] ?? '',
        };
        break;
      case 'onTimerExpire':
        trigger = { type: 'onTimerExpire', timerId: game.timers[0]?.id ?? '' };
        break;
    }
    patchRule(ruleId, (r) => ({ ...r, trigger }));
  };

  const addCondition = (ruleId: string) => {
    const defaultCond: ConditionDef = game.variables[0]
      ? {
          type: 'variableCompare',
          variableId: game.variables[0].id,
          operator: '==',
          value: game.variables[0].initialValue,
        }
      : game.zones[0]
      ? { type: 'inZone', zoneId: game.zones[0].id }
      : game.items[0]
      ? { type: 'hasItem', itemId: game.items[0].id }
      : { type: 'taskStatus', taskId: game.tasks[0]?.id ?? '', status: 'completed' };
    patchRule(ruleId, (r) => ({ ...r, conditions: [...r.conditions, defaultCond] }));
  };

  const addAction = (ruleId: string) => {
    patchRule(ruleId, (r) => ({
      ...r,
      actions: [...r.actions, { type: 'showMessage', title: 'Nachricht', text: '' }],
    }));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">Regeln (Wenn-Falls-Dann)</h2>
          <p className="text-xs text-slate-500">
            Verknüpfe Zonen, Befehle, Gegenstände, Charaktere, QR-Codes, Dialoge, Timer und Medien.
          </p>
        </div>
        <button
          type="button"
          onClick={addRule}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" /> Neue Regel
        </button>
      </div>

      {game.rules.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          Noch keine Regeln angelegt.
        </div>
      ) : (
        <div className="space-y-4">
          {game.rules.map((rule) => {
            const cmdEntity =
              rule.trigger.type === 'onCommand'
                ? entities.find((e) => e.id === (rule.trigger as { entityId: string }).entityId)
                : undefined;
            const cmdDef =
              rule.trigger.type === 'onCommand'
                ? cmdEntity?.commands.find(
                    (c) => c.id === (rule.trigger as { commandId: string }).commandId
                  )
                : undefined;
            const inputDef =
              rule.trigger.type === 'onInputAnswer'
                ? game.inputs.find(
                    (inp) => inp.id === (rule.trigger as { inputId: string }).inputId
                  )
                : undefined;

            return (
              <div
                key={rule.id}
                className={`rounded-2xl border bg-white p-4 shadow-sm space-y-4 ${
                  rule.enabled ? 'border-slate-200' : 'border-slate-200 opacity-65'
                }`}
              >
                {/* Kopf */}
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="text"
                    value={rule.name}
                    onChange={(e) => patchRule(rule.id, (r) => ({ ...r, name: e.target.value }))}
                    className="flex-1 min-w-[200px] rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold"
                  />
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(rule.once)}
                      onChange={(e) =>
                        patchRule(rule.id, (r) => ({ ...r, once: e.target.checked }))
                      }
                      className="h-4 w-4 accent-emerald-600"
                    />
                    Nur einmal
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rule.enabled}
                      onChange={(e) =>
                        patchRule(rule.id, (r) => ({ ...r, enabled: e.target.checked }))
                      }
                      className="h-4 w-4 accent-emerald-600"
                    />
                    Aktiv
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      updateGame((g) => ({
                        ...g,
                        rules: g.rules.filter((r) => r.id !== rule.id),
                      }))
                    }
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {/* WENN */}
                <div className="rounded-xl bg-blue-50/70 border border-blue-100 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-blue-600 px-2 py-0.5 text-[11px] font-bold uppercase text-white">
                      Wenn
                    </span>
                    <select
                      value={rule.trigger.type}
                      onChange={(e) =>
                        changeTriggerType(rule.id, e.target.value as TriggerDef['type'])
                      }
                      className="rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-sm"
                    >
                      <option value="onGameStart">Spiel startet</option>
                      <option value="onZoneEnter">Zone betreten</option>
                      <option value="onZoneExit">Zone verlassen</option>
                      <option value="onQrScan">QR-Code gescannt</option>
                      <option value="onCommand">Befehl ausgeführt</option>
                      <option value="onInputAnswer">Dialog beantwortet</option>
                      <option value="onTimerExpire">Timer abgelaufen</option>
                    </select>

                    {(rule.trigger.type === 'onZoneEnter' ||
                      rule.trigger.type === 'onZoneExit') && (
                      <select
                        value={rule.trigger.zoneId}
                        onChange={(e) => {
                          const zoneId = e.target.value;
                          patchRule(rule.id, (r) => ({
                            ...r,
                            trigger:
                              r.trigger.type === 'onZoneExit'
                                ? { type: 'onZoneExit', zoneId }
                                : { type: 'onZoneEnter', zoneId },
                          }));
                        }}
                        className="rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-sm"
                      >
                        <option value="">— Zone wählen —</option>
                        {game.zones.map((z) => (
                          <option key={z.id} value={z.id}>
                            {z.name}
                          </option>
                        ))}
                      </select>
                    )}

                    {rule.trigger.type === 'onQrScan' && (
                      <select
                        value={rule.trigger.qrCodeId}
                        onChange={(e) =>
                          patchRule(rule.id, (r) => ({
                            ...r,
                            trigger: { type: 'onQrScan', qrCodeId: e.target.value },
                          }))
                        }
                        className="rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-sm"
                      >
                        <option value="">— QR-Code wählen —</option>
                        {game.qrCodes.map((q) => (
                          <option key={q.id} value={q.id}>
                            {q.label} ({q.code})
                          </option>
                        ))}
                      </select>
                    )}

                    {rule.trigger.type === 'onCommand' && (
                      <>
                        <select
                          value={rule.trigger.entityId}
                          onChange={(e) => {
                            const ent = entities.find((item) => item.id === e.target.value);
                            patchRule(rule.id, (r) => ({
                              ...r,
                              trigger: {
                                type: 'onCommand',
                                entityId: e.target.value,
                                commandId: ent?.commands[0]?.id ?? '',
                              },
                            }));
                          }}
                          className="rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-sm"
                        >
                          <option value="">— Objekt wählen —</option>
                          {entities.map((ent) => (
                            <option key={ent.id} value={ent.id}>
                              {ent.label}
                            </option>
                          ))}
                        </select>
                        <select
                          value={rule.trigger.commandId}
                          onChange={(e) =>
                            patchRule(rule.id, (r) => ({
                              ...r,
                              trigger:
                                r.trigger.type === 'onCommand'
                                  ? { ...r.trigger, commandId: e.target.value, targetItemId: undefined }
                                  : r.trigger,
                            }))
                          }
                          className="rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-sm"
                        >
                          <option value="">— Befehl —</option>
                          {(cmdEntity?.commands ?? []).map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                        {cmdDef?.requiresTargetItem && (
                          <select
                            value={rule.trigger.targetItemId || ''}
                            onChange={(e) =>
                              patchRule(rule.id, (r) => ({
                                ...r,
                                trigger:
                                  r.trigger.type === 'onCommand'
                                    ? { ...r.trigger, targetItemId: e.target.value || undefined }
                                    : r.trigger,
                              }))
                            }
                            className="rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-sm"
                          >
                            <option value="">— Ziel-Gegenstand —</option>
                            {game.items.map((it) => (
                              <option key={it.id} value={it.id}>
                                mit: {it.name}
                              </option>
                            ))}
                          </select>
                        )}
                      </>
                    )}

                    {rule.trigger.type === 'onInputAnswer' && (
                      <>
                        <select
                          value={rule.trigger.inputId}
                          onChange={(e) => {
                            const nextInp = game.inputs.find((i) => i.id === e.target.value);
                            patchRule(rule.id, (r) => ({
                              ...r,
                              trigger:
                                r.trigger.type === 'onInputAnswer'
                                  ? {
                                      ...r.trigger,
                                      inputId: e.target.value,
                                      expectedAnswer: nextInp?.choices[0] ?? '',
                                    }
                                  : r.trigger,
                            }));
                          }}
                          className="rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-sm"
                        >
                          <option value="">— Dialog wählen —</option>
                          {game.inputs.map((inp) => (
                            <option key={inp.id} value={inp.id}>
                              {inp.name}
                            </option>
                          ))}
                        </select>
                        <select
                          value={rule.trigger.matchMode}
                          onChange={(e) =>
                            patchRule(rule.id, (r) => ({
                              ...r,
                              trigger:
                                r.trigger.type === 'onInputAnswer'
                                  ? {
                                      ...r.trigger,
                                      matchMode: e.target.value as 'any' | 'equals' | 'notEquals',
                                    }
                                  : r.trigger,
                            }))
                          }
                          className="rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-sm"
                        >
                          <option value="any">beliebige Antwort</option>
                          <option value="equals">Antwort ist gleich</option>
                          <option value="notEquals">Antwort ist ungleich</option>
                        </select>
                        {rule.trigger.matchMode !== 'any' &&
                          (inputDef?.inputType === 'choice' && inputDef.choices.length > 0 ? (
                            <select
                              value={rule.trigger.expectedAnswer || ''}
                              onChange={(e) =>
                                patchRule(rule.id, (r) => ({
                                  ...r,
                                  trigger:
                                    r.trigger.type === 'onInputAnswer'
                                      ? { ...r.trigger, expectedAnswer: e.target.value }
                                      : r.trigger,
                                }))
                              }
                              className="rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-sm"
                            >
                              <option value="">— Option —</option>
                              {inputDef.choices.map((ch, idx) => (
                                <option key={idx} value={ch}>
                                  {ch}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type="text"
                              placeholder="Erwartete Antwort…"
                              value={rule.trigger.expectedAnswer || ''}
                              onChange={(e) =>
                                patchRule(rule.id, (r) => ({
                                  ...r,
                                  trigger:
                                    r.trigger.type === 'onInputAnswer'
                                      ? { ...r.trigger, expectedAnswer: e.target.value }
                                      : r.trigger,
                                }))
                              }
                              className="w-40 rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-sm"
                            />
                          ))}
                      </>
                    )}

                    {rule.trigger.type === 'onTimerExpire' && (
                      <select
                        value={rule.trigger.timerId}
                        onChange={(e) =>
                          patchRule(rule.id, (r) => ({
                            ...r,
                            trigger: { type: 'onTimerExpire', timerId: e.target.value },
                          }))
                        }
                        className="rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-sm"
                      >
                        <option value="">— Timer wählen —</option>
                        {game.timers.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>

                {/* FALLS */}
                <div className="rounded-xl bg-amber-50/70 border border-amber-100 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-amber-500 px-2 py-0.5 text-[11px] font-bold uppercase text-white">
                        Falls
                      </span>
                      <select
                        value={rule.conditionMode}
                        onChange={(e) =>
                          patchRule(rule.id, (r) => ({
                            ...r,
                            conditionMode: e.target.value as 'all' | 'any',
                          }))
                        }
                        className="rounded-lg border border-amber-200 bg-white px-2 py-1 text-xs"
                      >
                        <option value="all">alle Bedingungen erfüllt</option>
                        <option value="any">mindestens eine erfüllt</option>
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() => addCondition(rule.id)}
                      className="text-xs font-semibold text-amber-800 hover:underline"
                    >
                      + Bedingung
                    </button>
                  </div>

                  {rule.conditions.map((cond, idx) => (
                    <div key={idx} className="flex flex-wrap items-center gap-2">
                      <select
                        value={cond.type}
                        onChange={(e) => {
                          const nextType = e.target.value as ConditionDef['type'];
                          let nextCond: ConditionDef;
                          switch (nextType) {
                            case 'variableCompare':
                              nextCond = {
                                type: 'variableCompare',
                                variableId: game.variables[0]?.id ?? '',
                                operator: '==',
                                value: game.variables[0]?.initialValue ?? false,
                              };
                              break;
                            case 'inZone':
                              nextCond = { type: 'inZone', zoneId: game.zones[0]?.id ?? '' };
                              break;
                            case 'hasItem':
                              nextCond = { type: 'hasItem', itemId: game.items[0]?.id ?? '' };
                              break;
                            case 'timerRunning':
                              nextCond = {
                                type: 'timerRunning',
                                timerId: game.timers[0]?.id ?? '',
                                running: true,
                              };
                              break;
                            case 'characterInZone':
                              nextCond = {
                                type: 'characterInZone',
                                characterId: game.characters[0]?.id ?? '',
                                zoneId: game.zones[0]?.id ?? '',
                              };
                              break;
                            default:
                              nextCond = {
                                type: 'taskStatus',
                                taskId: game.tasks[0]?.id ?? '',
                                status: 'completed',
                              };
                          }
                          patchRule(rule.id, (r) => ({
                            ...r,
                            conditions: r.conditions.map((c, i) => (i === idx ? nextCond : c)),
                          }));
                        }}
                        className="rounded-lg border border-amber-200 bg-white px-2 py-1 text-xs"
                      >
                        <option value="variableCompare">Variable vergleichen</option>
                        <option value="inZone">Spieler in Zone</option>
                        <option value="hasItem">Gegenstand im Inventar</option>
                        <option value="taskStatus">Aufgabenstatus</option>
                        <option value="timerRunning">Timer-Status</option>
                        <option value="characterInZone">Charakter in Zone</option>
                      </select>

                      {cond.type === 'variableCompare' && (
                        <>
                          <select
                            value={cond.variableId}
                            onChange={(e) =>
                              patchRule(rule.id, (r) => ({
                                ...r,
                                conditions: r.conditions.map((c, i) =>
                                  i === idx && c.type === 'variableCompare'
                                    ? { ...c, variableId: e.target.value }
                                    : c
                                ),
                              }))
                            }
                            className="rounded-lg border border-amber-200 bg-white px-2 py-1 text-xs"
                          >
                            <option value="">— Variable —</option>
                            {game.variables.map((v) => (
                              <option key={v.id} value={v.id}>
                                {v.name}
                              </option>
                            ))}
                          </select>
                          <select
                            value={cond.operator}
                            onChange={(e) =>
                              patchRule(rule.id, (r) => ({
                                ...r,
                                conditions: r.conditions.map((c, i) =>
                                  i === idx && c.type === 'variableCompare'
                                    ? { ...c, operator: e.target.value as ComparisonOperator }
                                    : c
                                ),
                              }))
                            }
                            className="rounded-lg border border-amber-200 bg-white px-2 py-1 text-xs"
                          >
                            {(['==', '!=', '>', '>=', '<', '<='] as ComparisonOperator[]).map(
                              (op) => (
                                <option key={op} value={op}>
                                  {op}
                                </option>
                              )
                            )}
                          </select>
                          <VariableValueInput
                            variable={game.variables.find((v) => v.id === cond.variableId)}
                            value={cond.value}
                            onChange={(val) =>
                              patchRule(rule.id, (r) => ({
                                ...r,
                                conditions: r.conditions.map((c, i) =>
                                  i === idx && c.type === 'variableCompare'
                                    ? { ...c, value: val }
                                    : c
                                ),
                              }))
                            }
                          />
                        </>
                      )}

                      {cond.type === 'inZone' && (
                        <>
                          <label className="inline-flex items-center gap-1 text-xs">
                            <input
                              type="checkbox"
                              checked={Boolean(cond.negated)}
                              onChange={(e) =>
                                patchRule(rule.id, (r) => ({
                                  ...r,
                                  conditions: r.conditions.map((c, i) =>
                                    i === idx && c.type === 'inZone'
                                      ? { ...c, negated: e.target.checked }
                                      : c
                                  ),
                                }))
                              }
                            />
                            NICHT
                          </label>
                          <select
                            value={cond.zoneId}
                            onChange={(e) =>
                              patchRule(rule.id, (r) => ({
                                ...r,
                                conditions: r.conditions.map((c, i) =>
                                  i === idx && c.type === 'inZone'
                                    ? { ...c, zoneId: e.target.value }
                                    : c
                                ),
                              }))
                            }
                            className="rounded-lg border border-amber-200 bg-white px-2 py-1 text-xs"
                          >
                            <option value="">— Zone —</option>
                            {game.zones.map((z) => (
                              <option key={z.id} value={z.id}>
                                {z.name}
                              </option>
                            ))}
                          </select>
                        </>
                      )}

                      {cond.type === 'hasItem' && (
                        <>
                          <label className="inline-flex items-center gap-1 text-xs">
                            <input
                              type="checkbox"
                              checked={Boolean(cond.negated)}
                              onChange={(e) =>
                                patchRule(rule.id, (r) => ({
                                  ...r,
                                  conditions: r.conditions.map((c, i) =>
                                    i === idx && c.type === 'hasItem'
                                      ? { ...c, negated: e.target.checked }
                                      : c
                                  ),
                                }))
                              }
                            />
                            NICHT
                          </label>
                          <select
                            value={cond.itemId}
                            onChange={(e) =>
                              patchRule(rule.id, (r) => ({
                                ...r,
                                conditions: r.conditions.map((c, i) =>
                                  i === idx && c.type === 'hasItem'
                                    ? { ...c, itemId: e.target.value }
                                    : c
                                ),
                              }))
                            }
                            className="rounded-lg border border-amber-200 bg-white px-2 py-1 text-xs"
                          >
                            <option value="">— Gegenstand —</option>
                            {game.items.map((it) => (
                              <option key={it.id} value={it.id}>
                                {it.name}
                              </option>
                            ))}
                          </select>
                        </>
                      )}

                      {cond.type === 'taskStatus' && (
                        <>
                          <select
                            value={cond.taskId}
                            onChange={(e) =>
                              patchRule(rule.id, (r) => ({
                                ...r,
                                conditions: r.conditions.map((c, i) =>
                                  i === idx && c.type === 'taskStatus'
                                    ? { ...c, taskId: e.target.value }
                                    : c
                                ),
                              }))
                            }
                            className="rounded-lg border border-amber-200 bg-white px-2 py-1 text-xs"
                          >
                            <option value="">— Aufgabe —</option>
                            {game.tasks.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.title}
                              </option>
                            ))}
                          </select>
                          <select
                            value={cond.status}
                            onChange={(e) =>
                              patchRule(rule.id, (r) => ({
                                ...r,
                                conditions: r.conditions.map((c, i) =>
                                  i === idx && c.type === 'taskStatus'
                                    ? { ...c, status: e.target.value as TaskStatus }
                                    : c
                                ),
                              }))
                            }
                            className="rounded-lg border border-amber-200 bg-white px-2 py-1 text-xs"
                          >
                            {(Object.keys(TASK_STATUS_LABELS) as TaskStatus[]).map((s) => (
                              <option key={s} value={s}>
                                {TASK_STATUS_LABELS[s]}
                              </option>
                            ))}
                          </select>
                        </>
                      )}

                      {cond.type === 'timerRunning' && (
                        <>
                          <select
                            value={cond.timerId}
                            onChange={(e) =>
                              patchRule(rule.id, (r) => ({
                                ...r,
                                conditions: r.conditions.map((c, i) =>
                                  i === idx && c.type === 'timerRunning'
                                    ? { ...c, timerId: e.target.value }
                                    : c
                                ),
                              }))
                            }
                            className="rounded-lg border border-amber-200 bg-white px-2 py-1 text-xs"
                          >
                            <option value="">— Timer —</option>
                            {game.timers.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name}
                              </option>
                            ))}
                          </select>
                          <select
                            value={cond.running ? 'true' : 'false'}
                            onChange={(e) =>
                              patchRule(rule.id, (r) => ({
                                ...r,
                                conditions: r.conditions.map((c, i) =>
                                  i === idx && c.type === 'timerRunning'
                                    ? { ...c, running: e.target.value === 'true' }
                                    : c
                                ),
                              }))
                            }
                            className="rounded-lg border border-amber-200 bg-white px-2 py-1 text-xs"
                          >
                            <option value="true">läuft</option>
                            <option value="false">gestoppt</option>
                          </select>
                        </>
                      )}

                      {cond.type === 'characterInZone' && (
                        <>
                          <select
                            value={cond.characterId}
                            onChange={(e) =>
                              patchRule(rule.id, (r) => ({
                                ...r,
                                conditions: r.conditions.map((c, i) =>
                                  i === idx && c.type === 'characterInZone'
                                    ? { ...c, characterId: e.target.value }
                                    : c
                                ),
                              }))
                            }
                            className="rounded-lg border border-amber-200 bg-white px-2 py-1 text-xs"
                          >
                            <option value="">— Charakter —</option>
                            {game.characters.map((ch) => (
                              <option key={ch.id} value={ch.id}>
                                {ch.name}
                              </option>
                            ))}
                          </select>
                          <span className="text-xs text-slate-500">in</span>
                          <select
                            value={cond.zoneId}
                            onChange={(e) =>
                              patchRule(rule.id, (r) => ({
                                ...r,
                                conditions: r.conditions.map((c, i) =>
                                  i === idx && c.type === 'characterInZone'
                                    ? { ...c, zoneId: e.target.value }
                                    : c
                                ),
                              }))
                            }
                            className="rounded-lg border border-amber-200 bg-white px-2 py-1 text-xs"
                          >
                            <option value="">— Zone —</option>
                            {game.zones.map((z) => (
                              <option key={z.id} value={z.id}>
                                {z.name}
                              </option>
                            ))}
                          </select>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          patchRule(rule.id, (r) => ({
                            ...r,
                            conditions: r.conditions.filter((_, i) => i !== idx),
                          }))
                        }
                        className="ml-auto text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* DANN */}
                <div className="rounded-xl bg-emerald-50/70 border border-emerald-100 p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="rounded bg-emerald-600 px-2 py-0.5 text-[11px] font-bold uppercase text-white">
                      Dann
                    </span>
                    <button
                      type="button"
                      onClick={() => addAction(rule.id)}
                      className="text-xs font-semibold text-emerald-800 hover:underline"
                    >
                      + Aktion
                    </button>
                  </div>

                  {rule.actions.map((action, idx) => (
                    <div
                      key={idx}
                      className="flex flex-wrap items-start gap-2 rounded-lg bg-white border border-emerald-100 p-2.5"
                    >
                      <select
                        value={action.type === 'giveItem' ? 'moveItem' : action.type}
                        onChange={(e) => {
                          const nextType = e.target.value as ActionDef['type'];
                          let nextAction: ActionDef;
                          switch (nextType) {
                            case 'showMessage':
                              nextAction = { type: 'showMessage', title: 'Nachricht', text: '' };
                              break;
                            case 'showInput':
                              nextAction = {
                                type: 'showInput',
                                inputId: game.inputs[0]?.id ?? '',
                              };
                              break;
                            case 'moveItem':
                              nextAction = {
                                type: 'moveItem',
                                itemId: game.items[0]?.id ?? '',
                                location: { type: 'inventory' },
                                visible: true,
                              };
                              break;
                            case 'moveCharacter':
                              nextAction = {
                                type: 'moveCharacter',
                                characterId: game.characters[0]?.id ?? '',
                                zoneId: game.zones[0]?.id,
                                visible: true,
                              };
                              break;
                            case 'controlTimer':
                              nextAction = {
                                type: 'controlTimer',
                                timerId: game.timers[0]?.id ?? '',
                                command: 'start',
                              };
                              break;
                            case 'playAudio':
                              nextAction = {
                                type: 'playAudio',
                                mediaId: audios[0]?.id ?? '',
                              };
                              break;
                            case 'setZoneState':
                              nextAction = {
                                type: 'setZoneState',
                                zoneId: game.zones[0]?.id ?? '',
                                active: true,
                                visible: true,
                              };
                              break;
                            case 'setTaskStatus':
                              nextAction = {
                                type: 'setTaskStatus',
                                taskId: game.tasks[0]?.id ?? '',
                                status: 'completed',
                              };
                              break;
                            case 'setVariable':
                              nextAction = {
                                type: 'setVariable',
                                variableId: game.variables[0]?.id ?? '',
                                operation: 'set',
                                value: game.variables[0]?.initialValue ?? true,
                              };
                              break;
                            default:
                              nextAction = {
                                type: 'finishGame',
                                title: 'Geschafft!',
                                message: game.meta.defaultFinishMessage || '',
                                finalCoordinates: game.meta.defaultFinalCoordinates || '',
                              };
                          }
                          patchRule(rule.id, (r) => ({
                            ...r,
                            actions: r.actions.map((a, i) => (i === idx ? nextAction : a)),
                          }));
                        }}
                        className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-medium"
                      >
                        <option value="showMessage">Nachricht anzeigen</option>
                        <option value="showInput">Dialog öffnen (Frage/Code)</option>
                        <option value="moveItem">Gegenstand verschieben</option>
                        <option value="moveCharacter">Charakter verschieben</option>
                        <option value="setZoneState">Zone ändern</option>
                        <option value="setTaskStatus">Aufgabenstatus setzen</option>
                        <option value="setVariable">Variable ändern</option>
                        <option value="controlTimer">Timer steuern</option>
                        <option value="playAudio">Audio abspielen</option>
                        <option value="finishGame">Spiel beenden (Final)</option>
                      </select>

                      <div className="flex-1 min-w-[220px] flex flex-wrap gap-2 items-center">
                        {action.type === 'showMessage' && (
                          <>
                            <input
                              type="text"
                              placeholder="Titel"
                              value={action.title}
                              onChange={(e) =>
                                patchRule(rule.id, (r) => ({
                                  ...r,
                                  actions: r.actions.map((a, i) =>
                                    i === idx && a.type === 'showMessage'
                                      ? { ...a, title: e.target.value }
                                      : a
                                  ),
                                }))
                              }
                              className="w-full sm:w-44 rounded-lg border border-slate-300 px-2 py-1 text-xs"
                            />
                            <input
                              type="text"
                              placeholder="Nachrichtentext…"
                              value={action.text}
                              onChange={(e) =>
                                patchRule(rule.id, (r) => ({
                                  ...r,
                                  actions: r.actions.map((a, i) =>
                                    i === idx && a.type === 'showMessage'
                                      ? { ...a, text: e.target.value }
                                      : a
                                  ),
                                }))
                              }
                              className="flex-1 min-w-[160px] rounded-lg border border-slate-300 px-2 py-1 text-xs"
                            />
                            {images.length > 0 && (
                              <select
                                value={action.mediaId || ''}
                                onChange={(e) =>
                                  patchRule(rule.id, (r) => ({
                                    ...r,
                                    actions: r.actions.map((a, i) =>
                                      i === idx && a.type === 'showMessage'
                                        ? { ...a, mediaId: e.target.value || undefined }
                                        : a
                                    ),
                                  }))
                                }
                                className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                              >
                                <option value="">Ohne Bild</option>
                                {images.map((m) => (
                                  <option key={m.id} value={m.id}>
                                    Bild: {m.label}
                                  </option>
                                ))}
                              </select>
                            )}
                          </>
                        )}

                        {action.type === 'showInput' && (
                          <select
                            value={action.inputId}
                            onChange={(e) =>
                              patchRule(rule.id, (r) => ({
                                ...r,
                                actions: r.actions.map((a, i) =>
                                  i === idx && a.type === 'showInput'
                                    ? { ...a, inputId: e.target.value }
                                    : a
                                ),
                              }))
                            }
                            className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                          >
                            <option value="">— Dialog wählen —</option>
                            {game.inputs.map((inp) => (
                              <option key={inp.id} value={inp.id}>
                                {inp.name}
                              </option>
                            ))}
                          </select>
                        )}

                        {(action.type === 'moveItem' || action.type === 'giveItem') && (() => {
                          const loc: ItemLocation =
                            action.type === 'giveItem' ? { type: 'inventory' } : action.location;
                          const vis = action.type === 'giveItem' ? true : action.visible ?? true;
                          return (
                            <>
                              <select
                                value={action.itemId}
                                onChange={(e) =>
                                  patchRule(rule.id, (r) => ({
                                    ...r,
                                    actions: r.actions.map((a, i) =>
                                      i === idx
                                        ? {
                                            type: 'moveItem',
                                            itemId: e.target.value,
                                            location: loc,
                                            visible: vis,
                                          }
                                        : a
                                    ),
                                  }))
                                }
                                className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                              >
                                <option value="">— Gegenstand —</option>
                                {game.items.map((it) => (
                                  <option key={it.id} value={it.id}>
                                    {it.name}
                                  </option>
                                ))}
                              </select>
                              <span className="text-xs text-slate-500">→</span>
                              <select
                                value={loc.type}
                                onChange={(e) => {
                                  const t = e.target.value as ItemLocation['type'];
                                  const nextLoc: ItemLocation =
                                    t === 'inventory'
                                      ? { type: 'inventory' }
                                      : t === 'zone'
                                      ? { type: 'zone', zoneId: game.zones[0]?.id ?? '' }
                                      : t === 'character'
                                      ? {
                                          type: 'character',
                                          characterId: game.characters[0]?.id ?? '',
                                        }
                                      : { type: 'hidden' };
                                  patchRule(rule.id, (r) => ({
                                    ...r,
                                    actions: r.actions.map((a, i) =>
                                      i === idx
                                        ? {
                                            type: 'moveItem',
                                            itemId: action.itemId,
                                            location: nextLoc,
                                            visible: vis,
                                          }
                                        : a
                                    ),
                                  }));
                                }}
                                className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                              >
                                <option value="inventory">Inventar</option>
                                <option value="zone">Zone</option>
                                <option value="character">Charakter</option>
                                <option value="hidden">Versteckt</option>
                              </select>
                              {loc.type === 'zone' && (
                                <select
                                  value={loc.zoneId}
                                  onChange={(e) =>
                                    patchRule(rule.id, (r) => ({
                                      ...r,
                                      actions: r.actions.map((a, i) =>
                                        i === idx
                                          ? {
                                              type: 'moveItem',
                                              itemId: action.itemId,
                                              location: { type: 'zone', zoneId: e.target.value },
                                              visible: vis,
                                            }
                                          : a
                                      ),
                                    }))
                                  }
                                  className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                                >
                                  <option value="">— Zone —</option>
                                  {game.zones.map((z) => (
                                    <option key={z.id} value={z.id}>
                                      {z.name}
                                    </option>
                                  ))}
                                </select>
                              )}
                              {loc.type === 'character' && (
                                <select
                                  value={loc.characterId}
                                  onChange={(e) =>
                                    patchRule(rule.id, (r) => ({
                                      ...r,
                                      actions: r.actions.map((a, i) =>
                                        i === idx
                                          ? {
                                              type: 'moveItem',
                                              itemId: action.itemId,
                                              location: {
                                                type: 'character',
                                                characterId: e.target.value,
                                              },
                                              visible: vis,
                                            }
                                          : a
                                      ),
                                    }))
                                  }
                                  className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                                >
                                  <option value="">— Charakter —</option>
                                  {game.characters.map((ch) => (
                                    <option key={ch.id} value={ch.id}>
                                      {ch.name}
                                    </option>
                                  ))}
                                </select>
                              )}
                              <label className="inline-flex items-center gap-1 text-xs">
                                <input
                                  type="checkbox"
                                  checked={vis}
                                  onChange={(e) =>
                                    patchRule(rule.id, (r) => ({
                                      ...r,
                                      actions: r.actions.map((a, i) =>
                                        i === idx
                                          ? {
                                              type: 'moveItem',
                                              itemId: action.itemId,
                                              location: loc,
                                              visible: e.target.checked,
                                            }
                                          : a
                                      ),
                                    }))
                                  }
                                />
                                sichtbar
                              </label>
                            </>
                          );
                        })()}

                        {action.type === 'moveCharacter' && (
                          <>
                            <select
                              value={action.characterId}
                              onChange={(e) =>
                                patchRule(rule.id, (r) => ({
                                  ...r,
                                  actions: r.actions.map((a, i) =>
                                    i === idx && a.type === 'moveCharacter'
                                      ? { ...a, characterId: e.target.value }
                                      : a
                                  ),
                                }))
                              }
                              className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                            >
                              <option value="">— Charakter —</option>
                              {game.characters.map((ch) => (
                                <option key={ch.id} value={ch.id}>
                                  {ch.name}
                                </option>
                              ))}
                            </select>
                            <span className="text-xs text-slate-500">→</span>
                            <select
                              value={action.zoneId || ''}
                              onChange={(e) =>
                                patchRule(rule.id, (r) => ({
                                  ...r,
                                  actions: r.actions.map((a, i) =>
                                    i === idx && a.type === 'moveCharacter'
                                      ? { ...a, zoneId: e.target.value || undefined }
                                      : a
                                  ),
                                }))
                              }
                              className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                            >
                              <option value="">Nirgends</option>
                              {game.zones.map((z) => (
                                <option key={z.id} value={z.id}>
                                  {z.name}
                                </option>
                              ))}
                            </select>
                            <label className="inline-flex items-center gap-1 text-xs">
                              <input
                                type="checkbox"
                                checked={action.visible ?? true}
                                onChange={(e) =>
                                  patchRule(rule.id, (r) => ({
                                    ...r,
                                    actions: r.actions.map((a, i) =>
                                      i === idx && a.type === 'moveCharacter'
                                        ? { ...a, visible: e.target.checked }
                                        : a
                                    ),
                                  }))
                                }
                              />
                              sichtbar
                            </label>
                          </>
                        )}

                        {action.type === 'controlTimer' && (
                          <>
                            <select
                              value={action.timerId}
                              onChange={(e) =>
                                patchRule(rule.id, (r) => ({
                                  ...r,
                                  actions: r.actions.map((a, i) =>
                                    i === idx && a.type === 'controlTimer'
                                      ? { ...a, timerId: e.target.value }
                                      : a
                                  ),
                                }))
                              }
                              className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                            >
                              <option value="">— Timer —</option>
                              {game.timers.map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.name}
                                </option>
                              ))}
                            </select>
                            <select
                              value={action.command}
                              onChange={(e) =>
                                patchRule(rule.id, (r) => ({
                                  ...r,
                                  actions: r.actions.map((a, i) =>
                                    i === idx && a.type === 'controlTimer'
                                      ? {
                                          ...a,
                                          command: e.target.value as 'start' | 'stop' | 'reset',
                                        }
                                      : a
                                  ),
                                }))
                              }
                              className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                            >
                              <option value="start">starten</option>
                              <option value="stop">stoppen</option>
                              <option value="reset">zurücksetzen</option>
                            </select>
                          </>
                        )}

                        {action.type === 'playAudio' && (
                          <select
                            value={action.mediaId}
                            onChange={(e) =>
                              patchRule(rule.id, (r) => ({
                                ...r,
                                actions: r.actions.map((a, i) =>
                                  i === idx && a.type === 'playAudio'
                                    ? { ...a, mediaId: e.target.value }
                                    : a
                                ),
                              }))
                            }
                            className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                          >
                            <option value="">— Audio wählen —</option>
                            {audios.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.label}
                              </option>
                            ))}
                          </select>
                        )}

                        {action.type === 'setZoneState' && (
                          <>
                            <select
                              value={action.zoneId}
                              onChange={(e) =>
                                patchRule(rule.id, (r) => ({
                                  ...r,
                                  actions: r.actions.map((a, i) =>
                                    i === idx && a.type === 'setZoneState'
                                      ? { ...a, zoneId: e.target.value }
                                      : a
                                  ),
                                }))
                              }
                              className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                            >
                              <option value="">— Zone —</option>
                              {game.zones.map((z) => (
                                <option key={z.id} value={z.id}>
                                  {z.name}
                                </option>
                              ))}
                            </select>
                            <label className="inline-flex items-center gap-1 text-xs">
                              <input
                                type="checkbox"
                                checked={Boolean(action.active)}
                                onChange={(e) =>
                                  patchRule(rule.id, (r) => ({
                                    ...r,
                                    actions: r.actions.map((a, i) =>
                                      i === idx && a.type === 'setZoneState'
                                        ? { ...a, active: e.target.checked }
                                        : a
                                    ),
                                  }))
                                }
                              />
                              aktiv
                            </label>
                            <label className="inline-flex items-center gap-1 text-xs">
                              <input
                                type="checkbox"
                                checked={Boolean(action.visible)}
                                onChange={(e) =>
                                  patchRule(rule.id, (r) => ({
                                    ...r,
                                    actions: r.actions.map((a, i) =>
                                      i === idx && a.type === 'setZoneState'
                                        ? { ...a, visible: e.target.checked }
                                        : a
                                    ),
                                  }))
                                }
                              />
                              sichtbar
                            </label>
                          </>
                        )}

                        {action.type === 'setTaskStatus' && (
                          <>
                            <select
                              value={action.taskId}
                              onChange={(e) =>
                                patchRule(rule.id, (r) => ({
                                  ...r,
                                  actions: r.actions.map((a, i) =>
                                    i === idx && a.type === 'setTaskStatus'
                                      ? { ...a, taskId: e.target.value }
                                      : a
                                  ),
                                }))
                              }
                              className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                            >
                              <option value="">— Aufgabe —</option>
                              {game.tasks.map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.title}
                                </option>
                              ))}
                            </select>
                            <select
                              value={action.status}
                              onChange={(e) =>
                                patchRule(rule.id, (r) => ({
                                  ...r,
                                  actions: r.actions.map((a, i) =>
                                    i === idx && a.type === 'setTaskStatus'
                                      ? { ...a, status: e.target.value as TaskStatus }
                                      : a
                                  ),
                                }))
                              }
                              className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                            >
                              {(Object.keys(TASK_STATUS_LABELS) as TaskStatus[]).map((s) => (
                                <option key={s} value={s}>
                                  {TASK_STATUS_LABELS[s]}
                                </option>
                              ))}
                            </select>
                          </>
                        )}

                        {action.type === 'setVariable' && (
                          <>
                            <select
                              value={action.variableId}
                              onChange={(e) =>
                                patchRule(rule.id, (r) => ({
                                  ...r,
                                  actions: r.actions.map((a, i) =>
                                    i === idx && a.type === 'setVariable'
                                      ? { ...a, variableId: e.target.value }
                                      : a
                                  ),
                                }))
                              }
                              className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                            >
                              <option value="">— Variable —</option>
                              {game.variables.map((v) => (
                                <option key={v.id} value={v.id}>
                                  {v.name}
                                </option>
                              ))}
                            </select>
                            <select
                              value={action.operation}
                              onChange={(e) =>
                                patchRule(rule.id, (r) => ({
                                  ...r,
                                  actions: r.actions.map((a, i) =>
                                    i === idx && a.type === 'setVariable'
                                      ? {
                                          ...a,
                                          operation: e.target.value as
                                            | 'set'
                                            | 'increment'
                                            | 'decrement'
                                            | 'random',
                                        }
                                      : a
                                  ),
                                }))
                              }
                              className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                            >
                              <option value="set">setzen auf</option>
                              <option value="increment">erhöhen um</option>
                              <option value="decrement">verringern um</option>
                              <option value="random">Zufallszahl (Min–Max)</option>
                            </select>
                            {action.operation === 'random' ? (
                              <>
                                <input
                                  type="number"
                                  value={Number(action.value)}
                                  onChange={(e) =>
                                    patchRule(rule.id, (r) => ({
                                      ...r,
                                      actions: r.actions.map((a, i) =>
                                        i === idx && a.type === 'setVariable'
                                          ? { ...a, value: Number(e.target.value) }
                                          : a
                                      ),
                                    }))
                                  }
                                  className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                                  placeholder="Min"
                                />
                                <span className="text-xs text-slate-500">bis</span>
                                <input
                                  type="number"
                                  value={Number(action.maxValue ?? 100)}
                                  onChange={(e) =>
                                    patchRule(rule.id, (r) => ({
                                      ...r,
                                      actions: r.actions.map((a, i) =>
                                        i === idx && a.type === 'setVariable'
                                          ? { ...a, maxValue: Number(e.target.value) }
                                          : a
                                      ),
                                    }))
                                  }
                                  className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                                  placeholder="Max"
                                />
                              </>
                            ) : (
                              <VariableValueInput
                                variable={game.variables.find((v) => v.id === action.variableId)}
                                value={action.value}
                                onChange={(val) =>
                                  patchRule(rule.id, (r) => ({
                                    ...r,
                                    actions: r.actions.map((a, i) =>
                                      i === idx && a.type === 'setVariable'
                                        ? { ...a, value: val }
                                        : a
                                    ),
                                  }))
                                }
                              />
                            )}
                          </>
                        )}

                        {action.type === 'finishGame' && (
                          <>
                            <input
                              type="text"
                              placeholder="Titel"
                              value={action.title}
                              onChange={(e) =>
                                patchRule(rule.id, (r) => ({
                                  ...r,
                                  actions: r.actions.map((a, i) =>
                                    i === idx && a.type === 'finishGame'
                                      ? { ...a, title: e.target.value }
                                      : a
                                  ),
                                }))
                              }
                              className="w-40 rounded-lg border border-slate-300 px-2 py-1 text-xs"
                            />
                            <input
                              type="text"
                              placeholder="Abschlussnachricht"
                              value={action.message}
                              onChange={(e) =>
                                patchRule(rule.id, (r) => ({
                                  ...r,
                                  actions: r.actions.map((a, i) =>
                                    i === idx && a.type === 'finishGame'
                                      ? { ...a, message: e.target.value }
                                      : a
                                  ),
                                }))
                              }
                              className="flex-1 min-w-[160px] rounded-lg border border-slate-300 px-2 py-1 text-xs"
                            />
                            <input
                              type="text"
                              placeholder="Final-Koordinaten"
                              value={action.finalCoordinates || ''}
                              onChange={(e) =>
                                patchRule(rule.id, (r) => ({
                                  ...r,
                                  actions: r.actions.map((a, i) =>
                                    i === idx && a.type === 'finishGame'
                                      ? { ...a, finalCoordinates: e.target.value }
                                      : a
                                  ),
                                }))
                              }
                              className="w-52 rounded-lg border border-slate-300 px-2 py-1 text-xs font-mono"
                            />
                          </>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          patchRule(rule.id, (r) => ({
                            ...r,
                            actions: r.actions.filter((_, i) => i !== idx),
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
            );
          })}
        </div>
      )}
    </div>
  );
}

interface VariableValueInputProps {
  variable?: VariableDef;
  value: VariableValue;
  onChange: (value: VariableValue) => void;
}

function VariableValueInput({ variable, value, onChange }: VariableValueInputProps) {
  if (variable?.type === 'boolean') {
    return (
      <select
        value={String(value)}
        onChange={(e) => onChange(e.target.value === 'true')}
        className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
      >
        <option value="true">true (Ja)</option>
        <option value="false">false (Nein)</option>
      </select>
    );
  }
  if (variable?.type === 'number') {
    return (
      <input
        type="number"
        value={Number(value)}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-24 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
      />
    );
  }
  return (
    <input
      type="text"
      value={String(value)}
      onChange={(e) => onChange(e.target.value)}
      className="w-32 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
    />
  );
}
