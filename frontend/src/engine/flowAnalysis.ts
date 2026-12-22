import { validateLuaSyntax } from './luaEngine';
import type { GameDefinition } from './schema';

export type FlowNodeKind =
  | 'start'
  | 'zone'
  | 'character'
  | 'item'
  | 'qr'
  | 'input'
  | 'dialog'
  | 'minigame'
  | 'timer'
  | 'rule'
  | 'finish';

export type FlowTargetTab =
  | 'overview'
  | 'zones'
  | 'items'
  | 'characters'
  | 'tasks'
  | 'inputs'
  | 'minigames'
  | 'qrcodes'
  | 'timers'
  | 'variables'
  | 'lua'
  | 'rules';

export interface FlowNode {
  id: string;
  kind: FlowNodeKind;
  label: string;
  subtitle?: string;
  tab: FlowTargetTab;
  issueCount: number;
}

export interface FlowEdge {
  from: string;
  to: string;
  label?: string;
  kind: 'trigger' | 'action' | 'contains';
}

export interface FlowIssue {
  severity: 'warning' | 'error';
  messageKey: string;
  vars?: Record<string, string | number>;
  nodeId?: string;
}

export function analyzeGameFlow(game: GameDefinition): {
  nodes: FlowNode[];
  edges: FlowEdge[];
  issues: FlowIssue[];
} {
  const nodes: FlowNode[] = [];
  const edges: FlowEdge[] = [];
  const issues: FlowIssue[] = [];
  const nodeIssueCounts = new Map<string, number>();

  const bumpIssue = (nodeId: string | undefined, issue: FlowIssue) => {
    issues.push({ ...issue, nodeId });
    if (nodeId) {
      nodeIssueCounts.set(nodeId, (nodeIssueCounts.get(nodeId) ?? 0) + 1);
    }
  };

  const zoneIds = new Set(game.zones.map((z) => z.id));
  const itemIds = new Set((game.items ?? []).map((i) => i.id));
  const charIds = new Set((game.characters ?? []).map((c) => c.id));
  const qrIds = new Set((game.qrCodes ?? []).map((q) => q.id));
  const inputIds = new Set((game.inputs ?? []).map((i) => i.id));
  const dialogIds = new Set((game.dialogs ?? []).map((d) => d.id));
  const mgIds = new Set((game.minigames ?? []).map((m) => m.id));
  const timerIds = new Set((game.timers ?? []).map((t) => t.id));
  const varIds = new Set((game.variables ?? []).map((v) => v.id));

  nodes.push({
    id: 'sys:start',
    kind: 'start',
    label: 'Start',
    subtitle: game.meta.title,
    tab: 'overview',
    issueCount: 0,
  });

  for (const z of game.zones) {
    nodes.push({
      id: `zone:${z.id}`,
      kind: 'zone',
      label: z.name,
      subtitle: z.active ? 'active' : 'inactive',
      tab: 'zones',
      issueCount: 0,
    });
  }
  for (const ch of game.characters ?? []) {
    nodes.push({
      id: `char:${ch.id}`,
      kind: 'character',
      label: ch.name,
      tab: 'characters',
      issueCount: 0,
    });
  }
  for (const it of game.items ?? []) {
    nodes.push({
      id: `item:${it.id}`,
      kind: 'item',
      label: it.name,
      tab: 'items',
      issueCount: 0,
    });
  }
  for (const qr of game.qrCodes ?? []) {
    nodes.push({
      id: `qr:${qr.id}`,
      kind: 'qr',
      label: qr.label,
      subtitle: qr.code,
      tab: 'qrcodes',
      issueCount: 0,
    });
  }
  for (const inp of game.inputs ?? []) {
    nodes.push({
      id: `input:${inp.id}`,
      kind: 'input',
      label: inp.name,
      tab: 'inputs',
      issueCount: 0,
    });
  }
  for (const dlg of game.dialogs ?? []) {
    nodes.push({
      id: `dialog:${dlg.id}`,
      kind: 'dialog',
      label: dlg.name,
      subtitle: `${dlg.nodes.length} nodes`,
      tab: 'inputs',
      issueCount: 0,
    });
  }
  for (const mg of game.minigames ?? []) {
    nodes.push({
      id: `mg:${mg.id}`,
      kind: 'minigame',
      label: mg.name,
      subtitle: mg.config.type,
      tab: 'minigames',
      issueCount: 0,
    });
  }
  for (const tm of game.timers ?? []) {
    nodes.push({
      id: `timer:${tm.id}`,
      kind: 'timer',
      label: tm.name,
      subtitle: `${tm.durationSeconds}s`,
      tab: 'timers',
      issueCount: 0,
    });
  }

  let hasFinishRule = false;
  const activatedZones = new Set<string>();
  const referencedInputs = new Set<string>();
  const referencedDialogs = new Set<string>();
  const referencedMinigames = new Set<string>();
  const referencedQrs = new Set<string>();

  if (game.luaScript?.trim()) {
    const check = validateLuaSyntax(game.luaScript, 'chunk');
    if (!check.ok) {
      bumpIssue('sys:start', {
        severity: 'error',
        messageKey: 'flow.issue.luaSyntaxError',
        vars: { target: 'Lua', error: check.error },
      });
    }
  }

  for (const rule of game.rules ?? []) {
    const rNodeId = `rule:${rule.id}`;
    nodes.push({
      id: rNodeId,
      kind: 'rule',
      label: rule.name,
      subtitle: rule.enabled ? rule.trigger.type : 'disabled',
      tab: 'rules',
      issueCount: 0,
    });

    const trig = rule.trigger;
    switch (trig.type) {
      case 'onGameStart':
        edges.push({ from: 'sys:start', to: rNodeId, kind: 'trigger' });
        break;
      case 'onZoneEnter':
      case 'onZoneExit':
        if (zoneIds.has(trig.zoneId)) {
          edges.push({ from: `zone:${trig.zoneId}`, to: rNodeId, kind: 'trigger' });
        } else {
          bumpIssue(rNodeId, {
            severity: 'error',
            messageKey: 'flow.issue.missingRef',
            vars: { rule: rule.name, ref: trig.zoneId || '?' },
          });
        }
        break;
      case 'onQrScan':
        if (qrIds.has(trig.qrCodeId)) {
          edges.push({ from: `qr:${trig.qrCodeId}`, to: rNodeId, kind: 'trigger' });
          if (rule.enabled) referencedQrs.add(trig.qrCodeId);
        } else {
          bumpIssue(rNodeId, {
            severity: 'error',
            messageKey: 'flow.issue.missingRef',
            vars: { rule: rule.name, ref: trig.qrCodeId || '?' },
          });
        }
        break;
      case 'onCommand':
        if (itemIds.has(trig.entityId)) {
          edges.push({ from: `item:${trig.entityId}`, to: rNodeId, kind: 'trigger' });
        } else if (charIds.has(trig.entityId)) {
          edges.push({ from: `char:${trig.entityId}`, to: rNodeId, kind: 'trigger' });
        } else {
          bumpIssue(rNodeId, {
            severity: 'error',
            messageKey: 'flow.issue.missingRef',
            vars: { rule: rule.name, ref: trig.entityId || '?' },
          });
        }
        if (trig.targetItemId && !itemIds.has(trig.targetItemId)) {
          bumpIssue(rNodeId, {
            severity: 'error',
            messageKey: 'flow.issue.missingRef',
            vars: { rule: rule.name, ref: trig.targetItemId },
          });
        }
        break;
      case 'onInputAnswer':
        if (inputIds.has(trig.inputId)) {
          edges.push({ from: `input:${trig.inputId}`, to: rNodeId, kind: 'trigger' });
          if (rule.enabled) referencedInputs.add(trig.inputId);
        } else {
          bumpIssue(rNodeId, {
            severity: 'error',
            messageKey: 'flow.issue.missingRef',
            vars: { rule: rule.name, ref: trig.inputId || '?' },
          });
        }
        break;
      case 'onDialogEnd':
        if (dialogIds.has(trig.dialogId)) {
          edges.push({ from: `dialog:${trig.dialogId}`, to: rNodeId, kind: 'trigger' });
          if (rule.enabled) referencedDialogs.add(trig.dialogId);
        } else {
          bumpIssue(rNodeId, {
            severity: 'error',
            messageKey: 'flow.issue.missingRef',
            vars: { rule: rule.name, ref: trig.dialogId || '?' },
          });
        }
        break;
      case 'onMinigameResult':
        if (mgIds.has(trig.minigameId)) {
          edges.push({ from: `mg:${trig.minigameId}`, to: rNodeId, kind: 'trigger' });
          if (rule.enabled) referencedMinigames.add(trig.minigameId);
        } else {
          bumpIssue(rNodeId, {
            severity: 'error',
            messageKey: 'flow.issue.missingRef',
            vars: { rule: rule.name, ref: trig.minigameId || '?' },
          });
        }
        break;
      case 'onTimerExpire':
        if (timerIds.has(trig.timerId)) {
          edges.push({ from: `timer:${trig.timerId}`, to: rNodeId, kind: 'trigger' });
        } else {
          bumpIssue(rNodeId, {
            severity: 'error',
            messageKey: 'flow.issue.missingRef',
            vars: { rule: rule.name, ref: trig.timerId || '?' },
          });
        }
        break;
    }

    for (const cond of rule.conditions) {
      if (cond.type === 'variableCompare' && !varIds.has(cond.variableId)) {
        bumpIssue(rNodeId, {
          severity: 'error',
          messageKey: 'flow.issue.missingRef',
          vars: { rule: rule.name, ref: cond.variableId || '?' },
        });
      }
      if (cond.type === 'inZone' && !zoneIds.has(cond.zoneId)) {
        bumpIssue(rNodeId, {
          severity: 'error',
          messageKey: 'flow.issue.missingRef',
          vars: { rule: rule.name, ref: cond.zoneId || '?' },
        });
      }
      if (cond.type === 'hasItem' && !itemIds.has(cond.itemId)) {
        bumpIssue(rNodeId, {
          severity: 'error',
          messageKey: 'flow.issue.missingRef',
          vars: { rule: rule.name, ref: cond.itemId || '?' },
        });
      }
      if (cond.type === 'timerRunning' && !timerIds.has(cond.timerId)) {
        bumpIssue(rNodeId, {
          severity: 'error',
          messageKey: 'flow.issue.missingRef',
          vars: { rule: rule.name, ref: cond.timerId || '?' },
        });
      }
      if (cond.type === 'characterInZone') {
        if (!charIds.has(cond.characterId)) {
          bumpIssue(rNodeId, {
            severity: 'error',
            messageKey: 'flow.issue.missingRef',
            vars: { rule: rule.name, ref: cond.characterId || '?' },
          });
        }
        if (!zoneIds.has(cond.zoneId)) {
          bumpIssue(rNodeId, {
            severity: 'error',
            messageKey: 'flow.issue.missingRef',
            vars: { rule: rule.name, ref: cond.zoneId || '?' },
          });
        }
      }
      if (cond.type === 'minigameSolved' && !mgIds.has(cond.minigameId)) {
        bumpIssue(rNodeId, {
          severity: 'error',
          messageKey: 'flow.issue.missingRef',
          vars: { rule: rule.name, ref: cond.minigameId || '?' },
        });
      }
      if (cond.type === 'allZonesVisited') {
        for (const zid of cond.zoneIds) {
          if (!zoneIds.has(zid)) {
            bumpIssue(rNodeId, {
              severity: 'error',
              messageKey: 'flow.issue.missingRef',
              vars: { rule: rule.name, ref: zid },
            });
          }
        }
      }
      if (cond.type === 'luaCondition') {
        const check = validateLuaSyntax(cond.code, 'expression');
        if (!check.ok) {
          bumpIssue(rNodeId, {
            severity: 'error',
            messageKey: 'flow.issue.luaSyntaxError',
            vars: { target: rule.name, error: check.error },
          });
        }
      }
    }

    for (const act of rule.actions) {
      switch (act.type) {
        case 'showInput':
          if (inputIds.has(act.inputId)) {
            edges.push({ from: rNodeId, to: `input:${act.inputId}`, kind: 'action' });
            if (rule.enabled) referencedInputs.add(act.inputId);
          } else {
            bumpIssue(rNodeId, {
              severity: 'error',
              messageKey: 'flow.issue.missingRef',
              vars: { rule: rule.name, ref: act.inputId || '?' },
            });
          }
          break;
        case 'startDialog':
          if (dialogIds.has(act.dialogId)) {
            edges.push({ from: rNodeId, to: `dialog:${act.dialogId}`, kind: 'action' });
            if (rule.enabled) referencedDialogs.add(act.dialogId);
          } else {
            bumpIssue(rNodeId, {
              severity: 'error',
              messageKey: 'flow.issue.missingRef',
              vars: { rule: rule.name, ref: act.dialogId || '?' },
            });
          }
          break;
        case 'openMinigame':
          if (mgIds.has(act.minigameId)) {
            edges.push({ from: rNodeId, to: `mg:${act.minigameId}`, kind: 'action' });
            if (rule.enabled) referencedMinigames.add(act.minigameId);
          } else {
            bumpIssue(rNodeId, {
              severity: 'error',
              messageKey: 'flow.issue.missingRef',
              vars: { rule: rule.name, ref: act.minigameId || '?' },
            });
          }
          break;
        case 'setZoneState':
          if (zoneIds.has(act.zoneId)) {
            edges.push({ from: rNodeId, to: `zone:${act.zoneId}`, kind: 'action' });
            if (rule.enabled && act.active) activatedZones.add(act.zoneId);
          } else {
            bumpIssue(rNodeId, {
              severity: 'error',
              messageKey: 'flow.issue.missingRef',
              vars: { rule: rule.name, ref: act.zoneId || '?' },
            });
          }
          break;
        case 'activateRandomZone':
          for (const zid of act.zoneIds) {
            if (zoneIds.has(zid)) {
              edges.push({ from: rNodeId, to: `zone:${zid}`, kind: 'action' });
              if (rule.enabled) activatedZones.add(zid);
            } else {
              bumpIssue(rNodeId, {
                severity: 'error',
                messageKey: 'flow.issue.missingRef',
                vars: { rule: rule.name, ref: zid },
              });
            }
          }
          break;
        case 'giveItem':
        case 'moveItem':
          if (itemIds.has(act.itemId)) {
            edges.push({ from: rNodeId, to: `item:${act.itemId}`, kind: 'action' });
          } else {
            bumpIssue(rNodeId, {
              severity: 'error',
              messageKey: 'flow.issue.missingRef',
              vars: { rule: rule.name, ref: act.itemId || '?' },
            });
          }
          break;
        case 'moveCharacter':
          if (charIds.has(act.characterId)) {
            edges.push({ from: rNodeId, to: `char:${act.characterId}`, kind: 'action' });
          } else {
            bumpIssue(rNodeId, {
              severity: 'error',
              messageKey: 'flow.issue.missingRef',
              vars: { rule: rule.name, ref: act.characterId || '?' },
            });
          }
          break;
        case 'controlTimer':
          if (timerIds.has(act.timerId)) {
            edges.push({ from: rNodeId, to: `timer:${act.timerId}`, kind: 'action' });
          } else {
            bumpIssue(rNodeId, {
              severity: 'error',
              messageKey: 'flow.issue.missingRef',
              vars: { rule: rule.name, ref: act.timerId || '?' },
            });
          }
          break;
        case 'setVariable':
          if (!varIds.has(act.variableId)) {
            bumpIssue(rNodeId, {
              severity: 'error',
              messageKey: 'flow.issue.missingRef',
              vars: { rule: rule.name, ref: act.variableId || '?' },
            });
          }
          break;
        case 'finishGame':
          if (rule.enabled) hasFinishRule = true;
          edges.push({ from: rNodeId, to: 'sys:finish', kind: 'action' });
          break;
        case 'runLua': {
          const check = validateLuaSyntax(act.code, 'chunk');
          if (!check.ok) {
            bumpIssue(rNodeId, {
              severity: 'error',
              messageKey: 'flow.issue.luaSyntaxError',
              vars: { target: act.label?.trim() || rule.name, error: check.error },
            });
          }
          if (rule.enabled && /\bcb\.finishGame\s*\(/.test(act.code)) {
            hasFinishRule = true;
            edges.push({ from: rNodeId, to: 'sys:finish', kind: 'action' });
          }
          break;
        }
      }
    }
  }

  nodes.push({
    id: 'sys:finish',
    kind: 'finish',
    label: 'Finish',
    subtitle: game.meta.defaultFinalCoordinates || undefined,
    tab: 'overview',
    issueCount: 0,
  });

  if (!hasFinishRule) {
    bumpIssue('sys:finish', {
      severity: 'warning',
      messageKey: 'flow.issue.noFinish',
    });
  }

  for (const z of game.zones) {
    if (!z.active && !z.visible && !activatedZones.has(z.id)) {
      bumpIssue(`zone:${z.id}`, {
        severity: 'warning',
        messageKey: 'flow.issue.unreachableZone',
        vars: { name: z.name },
      });
    }
  }

  for (const qr of game.qrCodes ?? []) {
    if (!referencedQrs.has(qr.id)) {
      bumpIssue(`qr:${qr.id}`, {
        severity: 'warning',
        messageKey: 'flow.issue.unusedQr',
        vars: { name: qr.label },
      });
    }
  }
  for (const inp of game.inputs ?? []) {
    if (!referencedInputs.has(inp.id)) {
      bumpIssue(`input:${inp.id}`, {
        severity: 'warning',
        messageKey: 'flow.issue.unusedInput',
        vars: { name: inp.name },
      });
    }
  }
  for (const dlg of game.dialogs ?? []) {
    if (!referencedDialogs.has(dlg.id)) {
      bumpIssue(`dialog:${dlg.id}`, {
        severity: 'warning',
        messageKey: 'flow.issue.unusedDialog',
        vars: { name: dlg.name },
      });
    }
  }
  for (const mg of game.minigames ?? []) {
    if (!referencedMinigames.has(mg.id)) {
      bumpIssue(`mg:${mg.id}`, {
        severity: 'warning',
        messageKey: 'flow.issue.unusedMinigame',
        vars: { name: mg.name },
      });
    }
  }

  return {
    nodes: nodes.map((n) => ({ ...n, issueCount: nodeIssueCounts.get(n.id) ?? 0 })),
    edges,
    issues,
  };
}
