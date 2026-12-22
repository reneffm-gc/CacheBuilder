import { Plus, Trash2 } from 'lucide-react';
import { validateLuaSyntax } from '../../engine/luaEngine';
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
import { useI18n } from '../../i18n/I18nContext';

interface RulesTabProps {
  game: GameDefinition;
  updateGame: (updater: (prev: GameDefinition) => GameDefinition) => void;
}

export function RulesTab({ game, updateGame }: RulesTabProps) {
  const { t } = useI18n();
  const images = game.media.filter((m) => m.kind === 'image');
  const audios = game.media.filter((m) => m.kind === 'audio');
  const entities = [
    ...game.items.map((i) => ({ id: i.id, label: `[Item] ${i.name}`, commands: i.commands })),
    ...game.characters.map((c) => ({
      id: c.id,
      label: `[${t('common.character')}] ${c.name}`,
      commands: c.commands,
    })),
  ];

  const taskStatusLabels: Record<TaskStatus, string> = {
    inactive: t('taskStatus.inactive'),
    active: t('taskStatus.active'),
    completed: t('taskStatus.completed'),
    failed: t('taskStatus.failed'),
  };

  const addRule = () => {
    const newRule: GameRule = {
      id: generateId('rule'),
      name: t('rules.newName', { n: game.rules.length + 1 }),
      enabled: true,
      once: true,
      trigger: { type: 'onGameStart' },
      conditionMode: 'all',
      conditions: [],
      actions: [
        {
          type: 'showMessage',
          title: t('rules.defaultMsgTitle'),
          text: t('rules.defaultMsgText'),
        },
      ],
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
      case 'onMinigameResult':
        trigger = {
          type: 'onMinigameResult',
          minigameId: game.minigames[0]?.id ?? '',
          outcome: 'solved',
        };
        break;
      case 'onDialogEnd':
        trigger = {
          type: 'onDialogEnd',
          dialogId: game.dialogs[0]?.id ?? '',
        };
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
      actions: [
        ...r.actions,
        { type: 'showMessage', title: t('player.messageLabel'), text: '' },
      ],
    }));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">{t('rules.title')}</h2>
          <p className="text-xs text-slate-500">{t('rules.subtitle')}</p>
        </div>
        <button
          type="button"
          onClick={addRule}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" /> {t('rules.add')}
        </button>
      </div>

      {game.rules.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          {t('rules.empty')}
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
                    {t('rules.once')}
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
                    {t('rules.active')}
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

                {/* WHEN */}
                <div className="rounded-xl bg-blue-50/70 border border-blue-100 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-blue-600 px-2 py-0.5 text-[11px] font-bold uppercase text-white">
                      {t('rules.when')}
                    </span>
                    <select
                      value={rule.trigger.type}
                      onChange={(e) =>
                        changeTriggerType(rule.id, e.target.value as TriggerDef['type'])
                      }
                      className="rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-sm"
                    >
                      <option value="onGameStart">{t('rules.trigStart')}</option>
                      <option value="onZoneEnter">{t('rules.trigZoneEnter')}</option>
                      <option value="onZoneExit">{t('rules.trigZoneExit')}</option>
                      <option value="onQrScan">{t('rules.trigQrScan')}</option>
                      <option value="onCommand">{t('rules.trigCommand')}</option>
                      <option value="onInputAnswer">{t('rules.trigInputAnswer')}</option>
                      <option value="onTimerExpire">{t('rules.trigTimerExpire')}</option>
                      <option value="onMinigameResult">{t('rules.trigMinigameResult')}</option>
                      <option value="onDialogEnd">{t('rules.trigDialogEnd')}</option>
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
                        <option value="">{t('rules.selectZone')}</option>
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
                        <option value="">{t('rules.selectQr')}</option>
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
                          <option value="">{t('rules.selectEntity')}</option>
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
                                  ? {
                                      ...r.trigger,
                                      commandId: e.target.value,
                                      targetItemId: undefined,
                                    }
                                  : r.trigger,
                            }))
                          }
                          className="rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-sm"
                        >
                          <option value="">{t('rules.selectCommand')}</option>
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
                            <option value="">{t('rules.selectTargetItem')}</option>
                            {game.items.map((it) => (
                              <option key={it.id} value={it.id}>
                                {t('rules.withItem', { name: it.name })}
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
                          <option value="">{t('rules.selectDialog')}</option>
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
                          <option value="any">{t('rules.matchAny')}</option>
                          <option value="equals">{t('rules.matchEquals')}</option>
                          <option value="notEquals">{t('rules.matchNotEquals')}</option>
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
                              <option value="">{t('rules.selectOption')}</option>
                              {inputDef.choices.map((ch, idx) => (
                                <option key={idx} value={ch}>
                                  {ch}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type="text"
                              placeholder={t('rules.expectedPlaceholder')}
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
                        <option value="">{t('rules.selectTimer')}</option>
                        {game.timers.map((tm) => (
                          <option key={tm.id} value={tm.id}>
                            {tm.name}
                          </option>
                        ))}
                      </select>
                    )}

                    {rule.trigger.type === 'onMinigameResult' && (
                      <>
                        <select
                          value={rule.trigger.minigameId}
                          onChange={(e) =>
                            patchRule(rule.id, (r) => ({
                              ...r,
                              trigger:
                                r.trigger.type === 'onMinigameResult'
                                  ? { ...r.trigger, minigameId: e.target.value }
                                  : r.trigger,
                            }))
                          }
                          className="rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-sm"
                        >
                          <option value="">{t('rules.selectMinigame')}</option>
                          {game.minigames.map((mg) => (
                            <option key={mg.id} value={mg.id}>
                              {mg.name}
                            </option>
                          ))}
                        </select>
                        <select
                          value={rule.trigger.outcome}
                          onChange={(e) =>
                            patchRule(rule.id, (r) => ({
                              ...r,
                              trigger:
                                r.trigger.type === 'onMinigameResult'
                                  ? {
                                      ...r.trigger,
                                      outcome: e.target.value as 'solved' | 'failed',
                                    }
                                  : r.trigger,
                            }))
                          }
                          className="rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-sm"
                        >
                          <option value="solved">{t('rules.outcomeSolved')}</option>
                          <option value="failed">{t('rules.outcomeFailed')}</option>
                        </select>
                      </>
                    )}

                    {rule.trigger.type === 'onDialogEnd' && (
                      <select
                        value={rule.trigger.dialogId}
                        onChange={(e) =>
                          patchRule(rule.id, (r) => ({
                            ...r,
                            trigger: { type: 'onDialogEnd', dialogId: e.target.value },
                          }))
                        }
                        className="rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-sm"
                      >
                        <option value="">{t('rules.selectBranchDialog')}</option>
                        {game.dialogs.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>

                {/* IF */}
                <div className="rounded-xl bg-amber-50/70 border border-amber-100 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-amber-500 px-2 py-0.5 text-[11px] font-bold uppercase text-white">
                        {t('rules.if')}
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
                        <option value="all">{t('rules.condAll')}</option>
                        <option value="any">{t('rules.condAny')}</option>
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() => addCondition(rule.id)}
                      className="text-xs font-semibold text-amber-800 hover:underline"
                    >
                      {t('rules.addCondition')}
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
                            case 'minigameSolved':
                              nextCond = {
                                type: 'minigameSolved',
                                minigameId: game.minigames[0]?.id ?? '',
                              };
                              break;
                            case 'timeWindow':
                              nextCond = {
                                type: 'timeWindow',
                                startTime: '20:00',
                                endTime: '06:00',
                                daysOfWeek: [],
                              };
                              break;
                            case 'allZonesVisited':
                              nextCond = {
                                type: 'allZonesVisited',
                                zoneIds: game.zones[0] ? [game.zones[0].id] : [],
                              };
                              break;
                            case 'luaCondition':
                              nextCond = {
                                type: 'luaCondition',
                                code: '',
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
                        <option value="variableCompare">{t('rules.condVar')}</option>
                        <option value="inZone">{t('rules.condInZone')}</option>
                        <option value="hasItem">{t('rules.condHasItem')}</option>
                        <option value="taskStatus">{t('rules.condTaskStatus')}</option>
                        <option value="timerRunning">{t('rules.condTimerRunning')}</option>
                        <option value="characterInZone">{t('rules.condCharInZone')}</option>
                        <option value="minigameSolved">{t('rules.condMinigameSolved')}</option>
                        <option value="timeWindow">{t('rules.condTimeWindow')}</option>
                        <option value="allZonesVisited">{t('rules.condAllZonesVisited')}</option>
                        <option value="luaCondition">{t('rules.condLua')}</option>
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
                            <option value="">— {t('common.variable')} —</option>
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
                            {t('common.not')}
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
                            <option value="">— {t('common.zone')} —</option>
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
                            {t('common.not')}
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
                            <option value="">— {t('common.item')} —</option>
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
                            <option value="">— {t('common.task')} —</option>
                            {game.tasks.map((tk) => (
                              <option key={tk.id} value={tk.id}>
                                {tk.title}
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
                            {(Object.keys(taskStatusLabels) as TaskStatus[]).map((s) => (
                              <option key={s} value={s}>
                                {taskStatusLabels[s]}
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
                            <option value="">— {t('common.timer')} —</option>
                            {game.timers.map((tm) => (
                              <option key={tm.id} value={tm.id}>
                                {tm.name}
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
                            <option value="true">{t('rules.timerRunning')}</option>
                            <option value="false">{t('rules.timerStopped')}</option>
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
                            <option value="">— {t('common.character')} —</option>
                            {game.characters.map((ch) => (
                              <option key={ch.id} value={ch.id}>
                                {ch.name}
                              </option>
                            ))}
                          </select>
                          <span className="text-xs text-slate-500">{t('rules.in')}</span>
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
                            <option value="">— {t('common.zone')} —</option>
                            {game.zones.map((z) => (
                              <option key={z.id} value={z.id}>
                                {z.name}
                              </option>
                            ))}
                          </select>
                        </>
                      )}

                      {cond.type === 'minigameSolved' && (
                        <>
                          <label className="inline-flex items-center gap-1 text-xs">
                            <input
                              type="checkbox"
                              checked={Boolean(cond.negated)}
                              onChange={(e) =>
                                patchRule(rule.id, (r) => ({
                                  ...r,
                                  conditions: r.conditions.map((c, i) =>
                                    i === idx && c.type === 'minigameSolved'
                                      ? { ...c, negated: e.target.checked }
                                      : c
                                  ),
                                }))
                              }
                            />
                            {t('common.not')}
                          </label>
                          <select
                            value={cond.minigameId}
                            onChange={(e) =>
                              patchRule(rule.id, (r) => ({
                                ...r,
                                conditions: r.conditions.map((c, i) =>
                                  i === idx && c.type === 'minigameSolved'
                                    ? { ...c, minigameId: e.target.value }
                                    : c
                                ),
                              }))
                            }
                            className="rounded-lg border border-amber-200 bg-white px-2 py-1 text-xs"
                          >
                            <option value="">{t('rules.selectMinigame')}</option>
                            {game.minigames.map((mg) => (
                              <option key={mg.id} value={mg.id}>
                                {mg.name}
                              </option>
                            ))}
                          </select>
                        </>
                      )}

                      {cond.type === 'timeWindow' && (
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="inline-flex items-center gap-1 text-xs">
                            <input
                              type="checkbox"
                              checked={Boolean(cond.negated)}
                              onChange={(e) =>
                                patchRule(rule.id, (r) => ({
                                  ...r,
                                  conditions: r.conditions.map((c, i) =>
                                    i === idx && c.type === 'timeWindow'
                                      ? { ...c, negated: e.target.checked }
                                      : c
                                  ),
                                }))
                              }
                            />
                            {t('common.not')}
                          </label>
                          <input
                            type="time"
                            value={cond.startTime || ''}
                            onChange={(e) =>
                              patchRule(rule.id, (r) => ({
                                ...r,
                                conditions: r.conditions.map((c, i) =>
                                  i === idx && c.type === 'timeWindow'
                                    ? { ...c, startTime: e.target.value || undefined }
                                    : c
                                ),
                              }))
                            }
                            className="rounded-lg border border-amber-200 bg-white px-2 py-1 text-xs"
                          />
                          <span className="text-xs text-slate-500">–</span>
                          <input
                            type="time"
                            value={cond.endTime || ''}
                            onChange={(e) =>
                              patchRule(rule.id, (r) => ({
                                ...r,
                                conditions: r.conditions.map((c, i) =>
                                  i === idx && c.type === 'timeWindow'
                                    ? { ...c, endTime: e.target.value || undefined }
                                    : c
                                ),
                              }))
                            }
                            className="rounded-lg border border-amber-200 bg-white px-2 py-1 text-xs"
                          />
                          <div className="flex gap-1">
                            {[
                              { d: 1, l: 'Mo' },
                              { d: 2, l: 'Di' },
                              { d: 3, l: 'Mi' },
                              { d: 4, l: 'Do' },
                              { d: 5, l: 'Fr' },
                              { d: 6, l: 'Sa' },
                              { d: 0, l: 'So' },
                            ].map(({ d, l }) => {
                              const active = (cond.daysOfWeek ?? []).includes(d);
                              return (
                                <button
                                  key={d}
                                  type="button"
                                  onClick={() =>
                                    patchRule(rule.id, (r) => ({
                                      ...r,
                                      conditions: r.conditions.map((c, i) => {
                                        if (i !== idx || c.type !== 'timeWindow') return c;
                                        const cur = c.daysOfWeek ?? [];
                                        const next = active
                                          ? cur.filter((x) => x !== d)
                                          : [...cur, d];
                                        return { ...c, daysOfWeek: next };
                                      }),
                                    }))
                                  }
                                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                    active
                                      ? 'bg-amber-600 text-white'
                                      : 'border border-amber-200 bg-white text-slate-600'
                                  }`}
                                >
                                  {l}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {cond.type === 'allZonesVisited' && (
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="inline-flex items-center gap-1 text-xs">
                            <input
                              type="checkbox"
                              checked={Boolean(cond.negated)}
                              onChange={(e) =>
                                patchRule(rule.id, (r) => ({
                                  ...r,
                                  conditions: r.conditions.map((c, i) =>
                                    i === idx && c.type === 'allZonesVisited'
                                      ? { ...c, negated: e.target.checked }
                                      : c
                                  ),
                                }))
                              }
                            />
                            {t('common.not')}
                          </label>
                          {game.zones.map((z) => {
                            const checked = cond.zoneIds.includes(z.id);
                            return (
                              <label
                                key={z.id}
                                className="inline-flex items-center gap-1 rounded bg-white border border-amber-200 px-2 py-0.5 text-[11px] cursor-pointer"
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) =>
                                    patchRule(rule.id, (r) => ({
                                      ...r,
                                      conditions: r.conditions.map((c, i) => {
                                        if (i !== idx || c.type !== 'allZonesVisited') return c;
                                        return {
                                          ...c,
                                          zoneIds: e.target.checked
                                            ? [...c.zoneIds, z.id]
                                            : c.zoneIds.filter((id) => id !== z.id),
                                        };
                                      }),
                                    }))
                                  }
                                />
                                {z.name}
                              </label>
                            );
                          })}
                        </div>
                      )}

                      {cond.type === 'luaCondition' && (() => {
                        const check = validateLuaSyntax(cond.code, 'expression');
                        return (
                          <div className="flex-1 min-w-[220px] space-y-1">
                            <input
                              type="text"
                              spellCheck={false}
                              value={cond.code}
                              placeholder={t('rules.condLuaPlaceholder')}
                              onChange={(e) =>
                                patchRule(rule.id, (r) => ({
                                  ...r,
                                  conditions: r.conditions.map((c, i) =>
                                    i === idx && c.type === 'luaCondition'
                                      ? { ...c, code: e.target.value }
                                      : c
                                  ),
                                }))
                              }
                              className="w-full rounded-lg border border-amber-200 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-emerald-100 placeholder:text-slate-500"
                            />
                            {cond.code.trim() && (
                              <div
                                className={`text-[10px] font-medium ${
                                  check.ok ? 'text-emerald-700' : 'text-red-600'
                                }`}
                              >
                                {check.ok ? t('lua.syntaxOk') : check.error}
                              </div>
                            )}
                          </div>
                        );
                      })()}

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

                {/* THEN */}
                <div className="rounded-xl bg-emerald-50/70 border border-emerald-100 p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="rounded bg-emerald-600 px-2 py-0.5 text-[11px] font-bold uppercase text-white">
                      {t('rules.then')}
                    </span>
                    <button
                      type="button"
                      onClick={() => addAction(rule.id)}
                      className="text-xs font-semibold text-emerald-800 hover:underline"
                    >
                      {t('rules.addAction')}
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
                              nextAction = {
                                type: 'showMessage',
                                title: t('player.messageLabel'),
                                text: '',
                              };
                              break;
                            case 'showInput':
                              nextAction = {
                                type: 'showInput',
                                inputId: game.inputs[0]?.id ?? '',
                              };
                              break;
                            case 'openMinigame':
                              nextAction = {
                                type: 'openMinigame',
                                minigameId: game.minigames[0]?.id ?? '',
                              };
                              break;
                            case 'startDialog':
                              nextAction = {
                                type: 'startDialog',
                                dialogId: game.dialogs[0]?.id ?? '',
                              };
                              break;
                            case 'addNote':
                              nextAction = {
                                type: 'addNote',
                                title: '',
                                text: '',
                              };
                              break;
                            case 'activateRandomZone':
                              nextAction = {
                                type: 'activateRandomZone',
                                zoneIds: game.zones.map((z) => z.id),
                                mode: 'nextUnvisited',
                                deactivateOthers: true,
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
                            case 'runLua':
                              nextAction = {
                                type: 'runLua',
                                label: '',
                                code: '',
                              };
                              break;
                            default:
                              nextAction = {
                                type: 'finishGame',
                                title: t('rules.defaultFinishTitle'),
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
                        <option value="showMessage">{t('rules.actShowMessage')}</option>
                        <option value="showInput">{t('rules.actShowInput')}</option>
                        <option value="openMinigame">{t('rules.actOpenMinigame')}</option>
                        <option value="startDialog">{t('rules.actStartDialog')}</option>
                        <option value="addNote">{t('rules.actAddNote')}</option>
                        <option value="activateRandomZone">
                          {t('rules.actActivateRandomZone')}
                        </option>
                        <option value="moveItem">{t('rules.actMoveItem')}</option>
                        <option value="moveCharacter">{t('rules.actMoveChar')}</option>
                        <option value="setZoneState">{t('rules.actSetZone')}</option>
                        <option value="setTaskStatus">{t('rules.actSetTask')}</option>
                        <option value="setVariable">{t('rules.actSetVar')}</option>
                        <option value="controlTimer">{t('rules.actControlTimer')}</option>
                        <option value="playAudio">{t('rules.actPlayAudio')}</option>
                        <option value="runLua">{t('rules.actRunLua')}</option>
                        <option value="finishGame">{t('rules.actFinishGame')}</option>
                      </select>

                      <div className="flex-1 min-w-[220px] flex flex-wrap gap-2 items-center">
                        {action.type === 'showMessage' && (
                          <>
                            <input
                              type="text"
                              placeholder={t('common.title')}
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
                              placeholder={t('rules.msgTextPlaceholder')}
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
                                <option value="">{t('rules.noImage')}</option>
                                {images.map((m) => (
                                  <option key={m.id} value={m.id}>
                                    {t('rules.imagePrefix', { label: m.label })}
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
                            <option value="">{t('rules.selectDialog')}</option>
                            {game.inputs.map((inp) => (
                              <option key={inp.id} value={inp.id}>
                                {inp.name}
                              </option>
                            ))}
                          </select>
                        )}

                        {action.type === 'openMinigame' && (
                          <select
                            value={action.minigameId}
                            onChange={(e) =>
                              patchRule(rule.id, (r) => ({
                                ...r,
                                actions: r.actions.map((a, i) =>
                                  i === idx && a.type === 'openMinigame'
                                    ? { ...a, minigameId: e.target.value }
                                    : a
                                ),
                              }))
                            }
                            className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                          >
                            <option value="">{t('rules.selectMinigame')}</option>
                            {game.minigames.map((mg) => (
                              <option key={mg.id} value={mg.id}>
                                {mg.name}
                              </option>
                            ))}
                          </select>
                        )}

                        {action.type === 'startDialog' && (
                          <select
                            value={action.dialogId}
                            onChange={(e) =>
                              patchRule(rule.id, (r) => ({
                                ...r,
                                actions: r.actions.map((a, i) =>
                                  i === idx && a.type === 'startDialog'
                                    ? { ...a, dialogId: e.target.value }
                                    : a
                                ),
                              }))
                            }
                            className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                          >
                            <option value="">{t('rules.selectBranchDialog')}</option>
                            {game.dialogs.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.name}
                              </option>
                            ))}
                          </select>
                        )}

                        {action.type === 'addNote' && (
                          <>
                            <input
                              type="text"
                              placeholder={t('common.title')}
                              value={action.title}
                              onChange={(e) =>
                                patchRule(rule.id, (r) => ({
                                  ...r,
                                  actions: r.actions.map((a, i) =>
                                    i === idx && a.type === 'addNote'
                                      ? { ...a, title: e.target.value }
                                      : a
                                  ),
                                }))
                              }
                              className="w-40 rounded-lg border border-slate-300 px-2 py-1 text-xs"
                            />
                            <input
                              type="text"
                              placeholder={t('rules.noteTextPlaceholder')}
                              value={action.text}
                              onChange={(e) =>
                                patchRule(rule.id, (r) => ({
                                  ...r,
                                  actions: r.actions.map((a, i) =>
                                    i === idx && a.type === 'addNote'
                                      ? { ...a, text: e.target.value }
                                      : a
                                  ),
                                }))
                              }
                              className="flex-1 min-w-[160px] rounded-lg border border-slate-300 px-2 py-1 text-xs"
                            />
                          </>
                        )}

                        {action.type === 'activateRandomZone' && (
                          <div className="w-full space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <select
                                value={action.mode}
                                onChange={(e) =>
                                  patchRule(rule.id, (r) => ({
                                    ...r,
                                    actions: r.actions.map((a, i) =>
                                      i === idx && a.type === 'activateRandomZone'
                                        ? {
                                            ...a,
                                            mode: e.target.value as 'nextUnvisited' | 'any',
                                          }
                                        : a
                                    ),
                                  }))
                                }
                                className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                              >
                                <option value="nextUnvisited">
                                  {t('rules.randomNextUnvisited')}
                                </option>
                                <option value="any">{t('rules.randomAny')}</option>
                              </select>
                              <label className="inline-flex items-center gap-1 text-xs">
                                <input
                                  type="checkbox"
                                  checked={Boolean(action.deactivateOthers)}
                                  onChange={(e) =>
                                    patchRule(rule.id, (r) => ({
                                      ...r,
                                      actions: r.actions.map((a, i) =>
                                        i === idx && a.type === 'activateRandomZone'
                                          ? { ...a, deactivateOthers: e.target.checked }
                                          : a
                                      ),
                                    }))
                                  }
                                />
                                {t('rules.deactivateOthers')}
                              </label>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {game.zones.map((z) => {
                                const checked = action.zoneIds.includes(z.id);
                                return (
                                  <label
                                    key={z.id}
                                    className="inline-flex items-center gap-1 rounded bg-slate-50 border border-slate-200 px-2 py-0.5 text-[11px] cursor-pointer"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={(e) =>
                                        patchRule(rule.id, (r) => ({
                                          ...r,
                                          actions: r.actions.map((a, i) => {
                                            if (i !== idx || a.type !== 'activateRandomZone') {
                                              return a;
                                            }
                                            return {
                                              ...a,
                                              zoneIds: e.target.checked
                                                ? [...a.zoneIds, z.id]
                                                : a.zoneIds.filter((id) => id !== z.id),
                                            };
                                          }),
                                        }))
                                      }
                                    />
                                    {z.name}
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {(action.type === 'moveItem' || action.type === 'giveItem') &&
                          (() => {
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
                                  <option value="">— {t('common.item')} —</option>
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
                                    const typ = e.target.value as ItemLocation['type'];
                                    const nextLoc: ItemLocation =
                                      typ === 'inventory'
                                        ? { type: 'inventory' }
                                        : typ === 'zone'
                                        ? { type: 'zone', zoneId: game.zones[0]?.id ?? '' }
                                        : typ === 'character'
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
                                    }))
                                  }}
                                  className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                                >
                                  <option value="inventory">{t('rules.locInventory')}</option>
                                  <option value="zone">{t('rules.locZone')}</option>
                                  <option value="character">{t('rules.locCharacter')}</option>
                                  <option value="hidden">{t('rules.locHidden')}</option>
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
                                    <option value="">— {t('common.zone')} —</option>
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
                                    <option value="">— {t('common.character')} —</option>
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
                                  {t('common.visible')}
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
                              <option value="">— {t('common.character')} —</option>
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
                              <option value="">{t('rules.nowhere')}</option>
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
                              {t('common.visible')}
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
                              <option value="">— {t('common.timer')} —</option>
                              {game.timers.map((tm) => (
                                <option key={tm.id} value={tm.id}>
                                  {tm.name}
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
                              <option value="start">{t('rules.timerStart')}</option>
                              <option value="stop">{t('rules.timerStop')}</option>
                              <option value="reset">{t('rules.timerReset')}</option>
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
                            <option value="">{t('rules.selectAudio')}</option>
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
                              <option value="">— {t('common.zone')} —</option>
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
                              {t('common.active')}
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
                              {t('common.visible')}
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
                              <option value="">— {t('common.task')} —</option>
                              {game.tasks.map((tk) => (
                                <option key={tk.id} value={tk.id}>
                                  {tk.title}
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
                              {(Object.keys(taskStatusLabels) as TaskStatus[]).map((s) => (
                                <option key={s} value={s}>
                                  {taskStatusLabels[s]}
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
                              <option value="">— {t('common.variable')} —</option>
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
                              <option value="set">{t('rules.varSet')}</option>
                              <option value="increment">{t('rules.varInc')}</option>
                              <option value="decrement">{t('rules.varDec')}</option>
                              <option value="random">{t('rules.varRandom')}</option>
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
                                <span className="text-xs text-slate-500">{t('rules.to')}</span>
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

                        {action.type === 'runLua' && (() => {
                          const check = validateLuaSyntax(action.code, 'chunk');
                          return (
                            <div className="w-full space-y-1.5">
                              <input
                                type="text"
                                placeholder={t('rules.actRunLuaLabelPlaceholder')}
                                value={action.label || ''}
                                onChange={(e) =>
                                  patchRule(rule.id, (r) => ({
                                    ...r,
                                    actions: r.actions.map((a, i) =>
                                      i === idx && a.type === 'runLua'
                                        ? { ...a, label: e.target.value }
                                        : a
                                    ),
                                  }))
                                }
                                className="w-full sm:w-64 rounded-lg border border-slate-300 px-2 py-1 text-xs"
                              />
                              <textarea
                                rows={4}
                                spellCheck={false}
                                placeholder={t('rules.actRunLuaPlaceholder')}
                                value={action.code}
                                onKeyDown={(e) => {
                                  if (e.key !== 'Tab') return;
                                  e.preventDefault();
                                  const el = e.currentTarget;
                                  const start = el.selectionStart;
                                  const end = el.selectionEnd;
                                  const next = `${action.code.slice(0, start)}  ${action.code.slice(end)}`;
                                  patchRule(rule.id, (r) => ({
                                    ...r,
                                    actions: r.actions.map((a, i) =>
                                      i === idx && a.type === 'runLua' ? { ...a, code: next } : a
                                    ),
                                  }));
                                  requestAnimationFrame(() => {
                                    el.selectionStart = el.selectionEnd = start + 2;
                                  });
                                }}
                                onChange={(e) =>
                                  patchRule(rule.id, (r) => ({
                                    ...r,
                                    actions: r.actions.map((a, i) =>
                                      i === idx && a.type === 'runLua'
                                        ? { ...a, code: e.target.value }
                                        : a
                                    ),
                                  }))
                                }
                                className="w-full rounded-lg border border-slate-300 bg-slate-950 p-2.5 font-mono text-xs text-emerald-100 placeholder:text-slate-500"
                              />
                              {action.code.trim() && (
                                <div
                                  className={`text-[10px] font-medium ${
                                    check.ok ? 'text-emerald-700' : 'text-red-600'
                                  }`}
                                >
                                  {check.ok ? t('lua.syntaxOk') : check.error}
                                </div>
                              )}
                            </div>
                          );
                        })()}

                        {action.type === 'finishGame' && (
                          <>
                            <input
                              type="text"
                              placeholder={t('common.title')}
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
                              placeholder={t('rules.finishMsgPlaceholder')}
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
                              placeholder={t('rules.finalCoordsPlaceholder')}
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
  const { t } = useI18n();
  if (variable?.type === 'boolean') {
    return (
      <select
        value={String(value)}
        onChange={(e) => onChange(e.target.value === 'true')}
        className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
      >
        <option value="true">{t('editor.vars.true')}</option>
        <option value="false">{t('editor.vars.false')}</option>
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
