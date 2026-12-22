import { isPointInZone } from './geo';
import {
  evaluateLuaCondition,
  executeLuaScript,
  type LuaExecutionResult,
} from './luaEngine';
import {
  generateCompletionCode,
  generateId,
  type ActionDef,
  type ConditionDef,
  type GameCharacter,
  type GameDefinition,
  type GameItem,
  type GameRule,
  type ItemLocation,
  type LatLng,
  type QrCodeDef,
  type TaskStatus,
  type TriggerDef,
  type VariableValue,
} from './schema';

export interface RuntimeMessage {
  id: string;
  title: string;
  text: string;
  mediaId?: string;
  timestamp: string;
}

export interface RuntimeLogEntry {
  id: string;
  timestamp: string;
  text: string;
}

export interface RuntimeZoneState {
  active: boolean;
  visible: boolean;
}

export interface RuntimeItemState {
  location: ItemLocation;
  visible: boolean;
}

export interface RuntimeCharacterState {
  zoneId?: string;
  visible: boolean;
}

export interface RuntimeTimerState {
  running: boolean;
  remainingSeconds: number;
  elapsedSeconds: number;
}

export interface RuntimeAudioEvent {
  id: string;
  mediaId: string;
  timestamp: string;
}

export interface RuntimeFinishInfo {
  title: string;
  message: string;
  finalCoordinates?: string;
  completionCode?: string;
}

export interface RuntimeNote {
  id: string;
  title: string;
  text: string;
  createdAt: string;
  source?: 'rule' | 'player';
}

export interface ActiveDialogState {
  dialogId: string;
  currentNodeId: string;
}

export interface RuntimeState {
  gameId: string;
  startedAt: string;
  status: 'playing' | 'finished';
  playerPosition: LatLng | null;
  playAnywhereAnchor: LatLng | null;
  simulatedNowIso?: string | null;
  zoneStates: Record<string, RuntimeZoneState>;
  itemStates: Record<string, RuntimeItemState>;
  characterStates: Record<string, RuntimeCharacterState>;
  timerStates: Record<string, RuntimeTimerState>;
  taskStates: Record<string, TaskStatus>;
  variables: Record<string, VariableValue>;
  inventoryItemIds: string[];
  insideZoneIds: string[];
  visitedZoneIds: string[];
  scannedQrIds: string[];
  firedOnceRuleIds: string[];
  messageQueue: RuntimeMessage[];
  pendingInputQueue: string[];
  pendingMinigameQueue: string[];
  solvedMinigameIds: string[];
  activeDialog: ActiveDialogState | null;
  notes: RuntimeNote[];
  lastInputAnswers: Record<string, string>;
  audioQueue: RuntimeAudioEvent[];
  finishInfo?: RuntimeFinishInfo;
  eventLog: RuntimeLogEntry[];
}

function appendLog(state: RuntimeState, text: string): RuntimeState {
  const entry: RuntimeLogEntry = {
    id: generateId('log'),
    timestamp: new Date().toISOString(),
    text,
  };
  return {
    ...state,
    eventLog: [...state.eventLog.slice(-99), entry],
  };
}

function syncInventoryIds(itemStates: Record<string, RuntimeItemState>): string[] {
  return Object.entries(itemStates)
    .filter(([, st]) => st.location.type === 'inventory')
    .map(([id]) => id);
}

function compareValues(
  left: VariableValue | undefined,
  operator: '==' | '!=' | '>' | '>=' | '<' | '<=',
  right: VariableValue
): boolean {
  if (operator === '==') return left === right;
  if (operator === '!=') return left !== right;

  const numLeft = Number(left);
  const numRight = Number(right);
  if (Number.isNaN(numLeft) || Number.isNaN(numRight)) {
    return false;
  }
  switch (operator) {
    case '>':
      return numLeft > numRight;
    case '>=':
      return numLeft >= numRight;
    case '<':
      return numLeft < numRight;
    case '<=':
      return numLeft <= numRight;
  }
}

function parseTimeToMinutes(hhmm?: string): number | null {
  if (!hhmm || !/^\d{1,2}:\d{2}$/.test(hhmm.trim())) return null;
  const [h, m] = hhmm.trim().split(':').map(Number);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export function isTimeWindowActive(
  cond: Extract<ConditionDef, { type: 'timeWindow' }>,
  now: Date
): boolean {
  let matches = true;

  if (cond.daysOfWeek && cond.daysOfWeek.length > 0) {
    matches = cond.daysOfWeek.includes(now.getDay());
  }

  if (matches) {
    const startMin = parseTimeToMinutes(cond.startTime);
    const endMin = parseTimeToMinutes(cond.endTime);
    if (startMin !== null && endMin !== null) {
      const curMin = now.getHours() * 60 + now.getMinutes();
      if (startMin <= endMin) {
        matches = curMin >= startMin && curMin <= endMin;
      } else {
        // Über Mitternacht (z. B. 20:00 – 06:00)
        matches = curMin >= startMin || curMin <= endMin;
      }
    } else if (startMin !== null) {
      matches = now.getHours() * 60 + now.getMinutes() >= startMin;
    } else if (endMin !== null) {
      matches = now.getHours() * 60 + now.getMinutes() <= endMin;
    }
  }

  return cond.negated ? !matches : matches;
}

export function evaluateCondition(
  state: RuntimeState,
  condition: ConditionDef,
  game?: GameDefinition
): boolean {
  switch (condition.type) {
    case 'variableCompare':
      return compareValues(
        state.variables[condition.variableId],
        condition.operator,
        condition.value
      );
    case 'inZone': {
      const inZone = state.insideZoneIds.includes(condition.zoneId);
      return condition.negated ? !inZone : inZone;
    }
    case 'taskStatus':
      return state.taskStates[condition.taskId] === condition.status;
    case 'hasItem': {
      const has = state.inventoryItemIds.includes(condition.itemId);
      return condition.negated ? !has : has;
    }
    case 'timerRunning':
      return Boolean(state.timerStates[condition.timerId]?.running) === condition.running;
    case 'characterInZone':
      return state.characterStates[condition.characterId]?.zoneId === condition.zoneId;
    case 'minigameSolved': {
      const solved = state.solvedMinigameIds.includes(condition.minigameId);
      return condition.negated ? !solved : solved;
    }
    case 'timeWindow': {
      const now = state.simulatedNowIso ? new Date(state.simulatedNowIso) : new Date();
      return isTimeWindowActive(condition, now);
    }
    case 'allZonesVisited': {
      const allVisited =
        condition.zoneIds.length > 0 &&
        condition.zoneIds.every((zid) => state.visitedZoneIds.includes(zid));
      return condition.negated ? !allVisited : allVisited;
    }
    case 'luaCondition': {
      if (!game || !condition.code.trim()) return false;
      return evaluateLuaCondition(game, state, condition.code).result;
    }
  }
}

export function evaluateConditions(
  state: RuntimeState,
  rule: GameRule,
  game?: GameDefinition
): boolean {
  if (rule.conditions.length === 0) {
    return true;
  }
  if (rule.conditionMode === 'any') {
    return rule.conditions.some((cond) => evaluateCondition(state, cond, game));
  }
  return rule.conditions.every((cond) => evaluateCondition(state, cond, game));
}

function triggersMatch(
  game: GameDefinition,
  expected: TriggerDef,
  actual: TriggerDef
): boolean {
  if (expected.type !== actual.type) return false;
  switch (expected.type) {
    case 'onGameStart':
      return true;
    case 'onZoneEnter':
    case 'onZoneExit':
      return actual.type === expected.type && expected.zoneId === actual.zoneId;
    case 'onQrScan':
      return actual.type === 'onQrScan' && expected.qrCodeId === actual.qrCodeId;
    case 'onCommand':
      return (
        actual.type === 'onCommand' &&
        expected.entityId === actual.entityId &&
        expected.commandId === actual.commandId &&
        (expected.targetItemId ?? '') === (actual.targetItemId ?? '')
      );
    case 'onInputAnswer': {
      if (actual.type !== 'onInputAnswer' || expected.inputId !== actual.inputId) {
        return false;
      }
      if (expected.matchMode === 'any') {
        return true;
      }
      const inputDef = (game.inputs ?? []).find((inp) => inp.id === expected.inputId);
      const caseSensitive = Boolean(inputDef?.caseSensitive);
      const rawGot = (actual.expectedAnswer ?? '').trim();
      const rawWant = (expected.expectedAnswer ?? '').trim();
      const got = caseSensitive ? rawGot : rawGot.toLowerCase();
      const want = caseSensitive ? rawWant : rawWant.toLowerCase();
      return expected.matchMode === 'equals' ? got === want : got !== want;
    }
    case 'onTimerExpire':
      return actual.type === 'onTimerExpire' && expected.timerId === actual.timerId;
    case 'onMinigameResult':
      return (
        actual.type === 'onMinigameResult' &&
        expected.minigameId === actual.minigameId &&
        expected.outcome === actual.outcome
      );
    case 'onDialogEnd':
      return (
        actual.type === 'onDialogEnd' &&
        expected.dialogId === actual.dialogId &&
        (!expected.lastNodeId || expected.lastNodeId === actual.lastNodeId)
      );
  }
}

function executeAction(
  game: GameDefinition,
  state: RuntimeState,
  action: ActionDef
): RuntimeState {
  switch (action.type) {
    case 'showMessage': {
      const msg: RuntimeMessage = {
        id: generateId('msg'),
        title: action.title,
        text: action.text,
        mediaId: action.mediaId,
        timestamp: new Date().toISOString(),
      };
      return {
        ...state,
        messageQueue: [...state.messageQueue, msg],
      };
    }
    case 'showInput': {
      const inputDef = (game.inputs ?? []).find((inp) => inp.id === action.inputId);
      if (!inputDef) {
        return appendLog(state, `Unbekannter Dialog angefordert: ${action.inputId}`);
      }
      const alreadyFront = state.pendingInputQueue[0] === action.inputId;
      const next = alreadyFront
        ? state
        : { ...state, pendingInputQueue: [...state.pendingInputQueue, action.inputId] };
      return appendLog(next, `Dialog geöffnet: „${inputDef.name}“`);
    }
    case 'openMinigame': {
      const mgDef = (game.minigames ?? []).find((m) => m.id === action.minigameId);
      if (!mgDef) {
        return appendLog(state, `Unbekanntes Minispiel angefordert: ${action.minigameId}`);
      }
      const alreadyFront = state.pendingMinigameQueue[0] === action.minigameId;
      const next = alreadyFront
        ? state
        : {
            ...state,
            pendingMinigameQueue: [...state.pendingMinigameQueue, action.minigameId],
          };
      return appendLog(next, `Minispiel geöffnet: „${mgDef.name}“`);
    }
    case 'startDialog': {
      const dialog = (game.dialogs ?? []).find((d) => d.id === action.dialogId);
      if (!dialog || !dialog.startNodeId) {
        return appendLog(state, `Unbekannter Dialog gestartet: ${action.dialogId}`);
      }
      return appendLog(
        {
          ...state,
          activeDialog: { dialogId: dialog.id, currentNodeId: dialog.startNodeId },
        },
        `Gespräch gestartet: „${dialog.name}“`
      );
    }
    case 'addNote': {
      const exists = state.notes.some(
        (n) => n.title === action.title && n.text === action.text
      );
      if (exists) {
        return state;
      }
      const note: RuntimeNote = {
        id: generateId('note'),
        title: action.title,
        text: action.text,
        createdAt: new Date().toISOString(),
        source: 'rule',
      };
      return appendLog(
        { ...state, notes: [...state.notes, note] },
        `Notiz gespeichert: „${action.title}“`
      );
    }
    case 'activateRandomZone': {
      const validIds = action.zoneIds.filter((zid) =>
        game.zones.some((z) => z.id === zid)
      );
      if (validIds.length === 0) return state;
      const pool =
        action.mode === 'nextUnvisited'
          ? validIds.filter((zid) => !state.visitedZoneIds.includes(zid))
          : validIds;
      const candidates = pool.length > 0 ? pool : validIds;
      const chosenId = candidates[Math.floor(Math.random() * candidates.length)];

      const zoneStates: Record<string, RuntimeZoneState> = { ...state.zoneStates };
      for (const zid of validIds) {
        const cur = zoneStates[zid] ?? { active: false, visible: false };
        if (zid === chosenId) {
          zoneStates[zid] = { active: true, visible: true };
        } else if (action.deactivateOthers) {
          zoneStates[zid] = { ...cur, active: false, visible: false };
        }
      }
      const chosenName = game.zones.find((z) => z.id === chosenId)?.name ?? chosenId;
      return appendLog(
        { ...state, zoneStates },
        `Zufällige Zone aktiviert: „${chosenName}“`
      );
    }
    case 'setZoneState': {
      const current = state.zoneStates[action.zoneId] ?? { active: false, visible: false };
      const zoneName = game.zones.find((z) => z.id === action.zoneId)?.name ?? action.zoneId;
      const updated: RuntimeZoneState = {
        active: action.active !== undefined ? action.active : current.active,
        visible: action.visible !== undefined ? action.visible : current.visible,
      };
      const next: RuntimeState = {
        ...state,
        zoneStates: {
          ...state.zoneStates,
          [action.zoneId]: updated,
        },
      };
      return appendLog(
        next,
        `Zone „${zoneName}“ aktualisiert (aktiv: ${updated.active ? 'ja' : 'nein'}, sichtbar: ${
          updated.visible ? 'ja' : 'nein'
        })`
      );
    }
    case 'setTaskStatus': {
      const taskTitle = game.tasks.find((t) => t.id === action.taskId)?.title ?? action.taskId;
      const next: RuntimeState = {
        ...state,
        taskStates: {
          ...state.taskStates,
          [action.taskId]: action.status,
        },
      };
      return appendLog(next, `Aufgabe „${taskTitle}“ → ${action.status}`);
    }
    case 'setVariable': {
      const def = game.variables.find((v) => v.id === action.variableId);
      const currentVal = state.variables[action.variableId];
      let nextVal: VariableValue = action.value;
      if (action.operation === 'increment') {
        nextVal = Number(currentVal ?? 0) + Number(action.value);
      } else if (action.operation === 'decrement') {
        nextVal = Number(currentVal ?? 0) - Number(action.value);
      } else if (action.operation === 'random') {
        const a = Math.round(Number(action.value));
        const b = Math.round(Number(action.maxValue ?? 100));
        const min = Math.min(a, b);
        const max = Math.max(a, b);
        nextVal = min + Math.floor(Math.random() * (max - min + 1));
      }
      const next: RuntimeState = {
        ...state,
        variables: {
          ...state.variables,
          [action.variableId]: nextVal,
        },
      };
      return appendLog(next, `Variable „${def?.name ?? action.variableId}“ = ${String(nextVal)}`);
    }
    case 'giveItem': {
      const current = state.itemStates[action.itemId] ?? {
        location: { type: 'hidden' as const },
        visible: true,
      };
      const itemStates: Record<string, RuntimeItemState> = {
        ...state.itemStates,
        [action.itemId]: {
          ...current,
          location: { type: 'inventory' },
          visible: true,
        },
      };
      const itemName = game.items.find((i) => i.id === action.itemId)?.name ?? action.itemId;
      return appendLog(
        {
          ...state,
          itemStates,
          inventoryItemIds: syncInventoryIds(itemStates),
        },
        `Gegenstand erhalten: „${itemName}“`
      );
    }
    case 'moveItem': {
      const current = state.itemStates[action.itemId] ?? {
        location: action.location,
        visible: true,
      };
      const updatedItem: RuntimeItemState = {
        location: action.location,
        visible: action.visible !== undefined ? action.visible : current.visible,
      };
      const itemStates: Record<string, RuntimeItemState> = {
        ...state.itemStates,
        [action.itemId]: updatedItem,
      };
      const itemName = game.items.find((i) => i.id === action.itemId)?.name ?? action.itemId;
      const locLabel = describeItemLocation(game, action.location);
      return appendLog(
        {
          ...state,
          itemStates,
          inventoryItemIds: syncInventoryIds(itemStates),
        },
        `Gegenstand „${itemName}“ → ${locLabel}`
      );
    }
    case 'moveCharacter': {
      const current = state.characterStates[action.characterId] ?? {
        zoneId: undefined,
        visible: true,
      };
      const updatedChar: RuntimeCharacterState = {
        zoneId: action.zoneId,
        visible: action.visible !== undefined ? action.visible : current.visible,
      };
      const charName =
        game.characters.find((c) => c.id === action.characterId)?.name ?? action.characterId;
      const zoneName = action.zoneId
        ? game.zones.find((z) => z.id === action.zoneId)?.name ?? action.zoneId
        : 'nirgends';
      return appendLog(
        {
          ...state,
          characterStates: {
            ...state.characterStates,
            [action.characterId]: updatedChar,
          },
        },
        `Charakter „${charName}“ → ${zoneName}`
      );
    }
    case 'controlTimer': {
      const def = game.timers.find((t) => t.id === action.timerId);
      if (!def) {
        return state;
      }
      const current = state.timerStates[action.timerId] ?? {
        running: false,
        remainingSeconds: def.durationSeconds,
        elapsedSeconds: 0,
      };
      let nextTimer: RuntimeTimerState = current;
      let verb = '';
      if (action.command === 'start') {
        nextTimer = {
          ...current,
          running: true,
          remainingSeconds:
            current.remainingSeconds <= 0 ? def.durationSeconds : current.remainingSeconds,
        };
        verb = 'gestartet';
      } else if (action.command === 'stop') {
        nextTimer = { ...current, running: false };
        verb = 'gestoppt';
      } else {
        nextTimer = {
          running: false,
          remainingSeconds: def.durationSeconds,
          elapsedSeconds: 0,
        };
        verb = 'zurückgesetzt';
      }
      return appendLog(
        {
          ...state,
          timerStates: {
            ...state.timerStates,
            [action.timerId]: nextTimer,
          },
        },
        `Timer „${def.name}“ ${verb}`
      );
    }
    case 'playAudio': {
      const asset = game.media.find((m) => m.id === action.mediaId);
      if (!asset || asset.kind !== 'audio') {
        return state;
      }
      const event: RuntimeAudioEvent = {
        id: generateId('aud'),
        mediaId: action.mediaId,
        timestamp: new Date().toISOString(),
      };
      return appendLog(
        {
          ...state,
          audioQueue: [...state.audioQueue, event],
        },
        `Audio abgespielt: „${asset.label}“`
      );
    }
    case 'finishGame': {
      const codeEnabled = game.meta.completionCodeEnabled !== false;
      const finishInfo: RuntimeFinishInfo = {
        title: action.title,
        message: action.message,
        finalCoordinates: action.finalCoordinates || game.meta.defaultFinalCoordinates || undefined,
        completionCode: codeEnabled
          ? state.finishInfo?.completionCode || generateCompletionCode()
          : undefined,
      };
      return appendLog(
        {
          ...state,
          status: 'finished',
          finishInfo,
        },
        `Spiel abgeschlossen: ${action.title}`
      );
    }
    case 'runLua': {
      const res = executeLuaScript(
        game,
        state,
        action.code,
        (s, a) => (a.type === 'runLua' ? s : executeAction(game, s, a)),
        { label: action.label }
      );
      let next = res.state;
      for (const line of res.logs) {
        next = appendLog(next, `Lua: ${line}`);
      }
      if (!res.ok && res.error) {
        const labelPart = action.label ? ` (${action.label})` : '';
        next = appendLog(next, `Lua-Fehler${labelPart}: ${res.error}`);
      }
      return next;
    }
  }
}

export function testRunLua(
  game: GameDefinition,
  state: RuntimeState,
  code: string,
  globalScript?: string
): LuaExecutionResult {
  const res = executeLuaScript(
    game,
    state,
    code,
    (s, a) => (a.type === 'runLua' ? s : executeAction(game, s, a)),
    { globalScript }
  );
  let next = res.state;
  for (const line of res.logs) {
    next = appendLog(next, `Lua: ${line}`);
  }
  if (!res.ok && res.error) {
    next = appendLog(next, `Lua-Fehler: ${res.error}`);
  }
  return { ...res, state: next };
}

function describeItemLocation(game: GameDefinition, loc: ItemLocation): string {
  switch (loc.type) {
    case 'hidden':
      return 'versteckt';
    case 'inventory':
      return 'Inventar';
    case 'zone':
      return game.zones.find((z) => z.id === loc.zoneId)?.name ?? loc.zoneId;
    case 'character':
      return game.characters.find((c) => c.id === loc.characterId)?.name ?? loc.characterId;
  }
}

function fireTrigger(
  game: GameDefinition,
  initialState: RuntimeState,
  trigger: TriggerDef
): { state: RuntimeState; rulesTriggered: number } {
  let state = initialState;
  let rulesTriggered = 0;

  for (const rule of game.rules) {
    if (!rule.enabled) continue;
    if (rule.once && state.firedOnceRuleIds.includes(rule.id)) continue;
    if (!triggersMatch(game, rule.trigger, trigger)) continue;
    if (!evaluateConditions(state, rule, game)) continue;

    rulesTriggered += 1;
    if (rule.once) {
      state = {
        ...state,
        firedOnceRuleIds: [...state.firedOnceRuleIds, rule.id],
      };
    }
    state = appendLog(state, `Regel ausgelöst: „${rule.name}“`);
    for (const action of rule.actions) {
      state = executeAction(game, state, action);
    }
  }

  return { state, rulesTriggered };
}

export function startGame(game: GameDefinition): RuntimeState {
  const zoneStates: Record<string, RuntimeZoneState> = {};
  for (const zone of game.zones) {
    zoneStates[zone.id] = { active: zone.active, visible: zone.visible };
  }

  const itemStates: Record<string, RuntimeItemState> = {};
  for (const item of game.items ?? []) {
    itemStates[item.id] = { location: item.location, visible: item.visible };
  }

  const characterStates: Record<string, RuntimeCharacterState> = {};
  for (const char of game.characters ?? []) {
    characterStates[char.id] = { zoneId: char.zoneId, visible: char.visible };
  }

  const timerStates: Record<string, RuntimeTimerState> = {};
  for (const timer of game.timers ?? []) {
    timerStates[timer.id] = {
      running: Boolean(timer.autoStart),
      remainingSeconds: Math.max(0, timer.durationSeconds),
      elapsedSeconds: 0,
    };
  }

  const taskStates: Record<string, TaskStatus> = {};
  for (const task of game.tasks) {
    taskStates[task.id] = task.status;
  }

  const variables: Record<string, VariableValue> = {};
  for (const variable of game.variables) {
    variables[variable.id] = variable.initialValue;
  }

  let state: RuntimeState = {
    gameId: game.id,
    startedAt: new Date().toISOString(),
    status: 'playing',
    playerPosition: null,
    playAnywhereAnchor: null,
    simulatedNowIso: null,
    zoneStates,
    itemStates,
    characterStates,
    timerStates,
    taskStates,
    variables,
    inventoryItemIds: syncInventoryIds(itemStates),
    insideZoneIds: [],
    visitedZoneIds: [],
    scannedQrIds: [],
    firedOnceRuleIds: [],
    messageQueue: [],
    pendingInputQueue: [],
    pendingMinigameQueue: [],
    solvedMinigameIds: [],
    activeDialog: null,
    notes: [],
    lastInputAnswers: {},
    audioQueue: [],
    eventLog: [],
  };

  state = appendLog(state, `Spiel gestartet: „${game.meta.title}“`);
  return fireTrigger(game, state, { type: 'onGameStart' }).state;
}

export function updatePosition(
  game: GameDefinition,
  currentState: RuntimeState,
  position: LatLng
): RuntimeState {
  const prevInside = currentState.insideZoneIds;
  const nextInside: string[] = [];

  for (const zone of game.zones) {
    const zState = currentState.zoneStates[zone.id];
    const isActive = zState ? zState.active : zone.active;
    if (isActive && isPointInZone(position, zone)) {
      nextInside.push(zone.id);
    }
  }

  const exited = prevInside.filter((id) => !nextInside.includes(id));
  const entered = nextInside.filter((id) => !prevInside.includes(id));
  const visitedZoneIds = [...currentState.visitedZoneIds];
  for (const id of entered) {
    if (!visitedZoneIds.includes(id)) {
      visitedZoneIds.push(id);
    }
  }

  let state: RuntimeState = {
    ...currentState,
    playerPosition: position,
    insideZoneIds: nextInside,
    visitedZoneIds,
  };

  for (const zoneId of exited) {
    const zoneName = game.zones.find((z) => z.id === zoneId)?.name ?? zoneId;
    state = appendLog(state, `Zone verlassen: „${zoneName}“`);
    state = fireTrigger(game, state, { type: 'onZoneExit', zoneId }).state;
  }

  for (const zoneId of entered) {
    const zoneName = game.zones.find((z) => z.id === zoneId)?.name ?? zoneId;
    state = appendLog(state, `Zone betreten: „${zoneName}“`);
    state = fireTrigger(game, state, { type: 'onZoneEnter', zoneId }).state;
  }

  const refreshedInside: string[] = [];
  for (const zone of game.zones) {
    const zState = state.zoneStates[zone.id];
    const isActive = zState ? zState.active : zone.active;
    if (isActive && isPointInZone(position, zone)) {
      refreshedInside.push(zone.id);
    }
  }
  return {
    ...state,
    insideZoneIds: refreshedInside,
  };
}

export function scanQrCode(
  game: GameDefinition,
  currentState: RuntimeState,
  rawCode: string
): { state: RuntimeState; matchedQr: QrCodeDef | null; rulesTriggered: number } {
  const normalized = rawCode.trim().toLowerCase();
  if (!normalized) {
    return { state: currentState, matchedQr: null, rulesTriggered: 0 };
  }

  const matchedQr =
    game.qrCodes.find((qr) => qr.code.trim().toLowerCase() === normalized) ?? null;

  if (!matchedQr) {
    return {
      state: appendLog(currentState, `Unbekannter QR-Code gescannt: „${rawCode.trim()}“`),
      matchedQr: null,
      rulesTriggered: 0,
    };
  }

  const scannedQrIds = currentState.scannedQrIds.includes(matchedQr.id)
    ? currentState.scannedQrIds
    : [...currentState.scannedQrIds, matchedQr.id];

  const state: RuntimeState = appendLog(
    {
      ...currentState,
      scannedQrIds,
    },
    `QR-Code erkannt: „${matchedQr.label}“ (${matchedQr.code})`
  );

  const result = fireTrigger(game, state, { type: 'onQrScan', qrCodeId: matchedQr.id });
  return {
    state: result.state,
    matchedQr,
    rulesTriggered: result.rulesTriggered,
  };
}

export function executeCommand(
  game: GameDefinition,
  currentState: RuntimeState,
  entityId: string,
  commandId: string,
  targetItemId?: string
): { state: RuntimeState; rulesTriggered: number } {
  const item = (game.items ?? []).find((i) => i.id === entityId);
  const character = (game.characters ?? []).find((c) => c.id === entityId);
  const entity = item ?? character;
  if (!entity) {
    return { state: currentState, rulesTriggered: 0 };
  }
  const cmd = entity.commands.find((c) => c.id === commandId);
  if (!cmd || !cmd.enabled) {
    return { state: currentState, rulesTriggered: 0 };
  }
  const targetName = targetItemId
    ? (game.items ?? []).find((i) => i.id === targetItemId)?.name ?? targetItemId
    : undefined;
  const logText = targetName
    ? `Befehl: ${entity.name} → „${cmd.label}“ mit „${targetName}“`
    : `Befehl: ${entity.name} → „${cmd.label}“`;
  const state = appendLog(currentState, logText);
  return fireTrigger(game, state, {
    type: 'onCommand',
    entityId,
    commandId,
    targetItemId,
  });
}

export function submitInputAnswer(
  game: GameDefinition,
  currentState: RuntimeState,
  inputId: string,
  rawAnswer: string
): { state: RuntimeState; rulesTriggered: number } {
  const inputDef = (game.inputs ?? []).find((inp) => inp.id === inputId);
  const answer = rawAnswer.trim();

  // Erstes Vorkommen von inputId aus der Queue entfernen
  const queueIndex = currentState.pendingInputQueue.indexOf(inputId);
  const pendingInputQueue =
    queueIndex >= 0
      ? currentState.pendingInputQueue.filter((_, idx) => idx !== queueIndex)
      : currentState.pendingInputQueue;

  let variables = currentState.variables;
  if (inputDef?.targetVariableId) {
    const varDef = game.variables.find((v) => v.id === inputDef.targetVariableId);
    let storedValue: VariableValue = answer;
    if (varDef?.type === 'number') {
      const parsed = Number(answer.replace(',', '.'));
      if (!Number.isNaN(parsed)) {
        storedValue = parsed;
      }
    } else if (varDef?.type === 'boolean') {
      storedValue = answer.toLowerCase() === 'true' || answer.toLowerCase() === 'ja';
    }
    variables = {
      ...variables,
      [inputDef.targetVariableId]: storedValue,
    };
  }

  const state = appendLog(
    {
      ...currentState,
      pendingInputQueue,
      variables,
      lastInputAnswers: {
        ...currentState.lastInputAnswers,
        [inputId]: answer,
      },
    },
    `Antwort auf „${inputDef?.name ?? inputId}“: „${answer}“`
  );

  return fireTrigger(game, state, {
    type: 'onInputAnswer',
    inputId,
    matchMode: 'equals',
    expectedAnswer: answer,
  });
}

export function dismissCurrentInput(state: RuntimeState): RuntimeState {
  if (state.pendingInputQueue.length === 0) {
    return state;
  }
  return {
    ...state,
    pendingInputQueue: state.pendingInputQueue.slice(1),
  };
}

export function completeMinigame(
  game: GameDefinition,
  currentState: RuntimeState,
  minigameId: string,
  outcome: 'solved' | 'failed'
): { state: RuntimeState; rulesTriggered: number } {
  const mgDef = (game.minigames ?? []).find((m) => m.id === minigameId);
  const queueIndex = currentState.pendingMinigameQueue.indexOf(minigameId);
  const pendingMinigameQueue =
    queueIndex >= 0
      ? currentState.pendingMinigameQueue.filter((_, idx) => idx !== queueIndex)
      : currentState.pendingMinigameQueue;

  const solvedMinigameIds =
    outcome === 'solved' && !currentState.solvedMinigameIds.includes(minigameId)
      ? [...currentState.solvedMinigameIds, minigameId]
      : currentState.solvedMinigameIds;

  const label = outcome === 'solved' ? 'gelöst' : 'abgebrochen';
  const state = appendLog(
    {
      ...currentState,
      pendingMinigameQueue,
      solvedMinigameIds,
    },
    `Minispiel „${mgDef?.name ?? minigameId}“ ${label}`
  );

  return fireTrigger(game, state, {
    type: 'onMinigameResult',
    minigameId,
    outcome,
  });
}

export function dismissCurrentMinigame(state: RuntimeState): RuntimeState {
  if (state.pendingMinigameQueue.length === 0) {
    return state;
  }
  return {
    ...state,
    pendingMinigameQueue: state.pendingMinigameQueue.slice(1),
  };
}

export function addPlayerNote(
  state: RuntimeState,
  title: string,
  text: string
): RuntimeState {
  const cleanTitle = title.trim();
  const cleanText = text.trim();
  if (!cleanTitle && !cleanText) return state;
  const note: RuntimeNote = {
    id: generateId('note'),
    title: cleanTitle || 'Notiz',
    text: cleanText,
    createdAt: new Date().toISOString(),
    source: 'player',
  };
  return { ...state, notes: [...state.notes, note] };
}

export function deletePlayerNote(state: RuntimeState, noteId: string): RuntimeState {
  return { ...state, notes: state.notes.filter((n) => n.id !== noteId) };
}

export function advanceDialog(
  game: GameDefinition,
  currentState: RuntimeState,
  choiceId: string
): { state: RuntimeState; rulesTriggered: number } {
  const active = currentState.activeDialog;
  if (!active) return { state: currentState, rulesTriggered: 0 };

  const dialog = (game.dialogs ?? []).find((d) => d.id === active.dialogId);
  const node = dialog?.nodes.find((n) => n.id === active.currentNodeId);
  const choice = node?.choices.find((c) => c.id === choiceId);
  if (!dialog || !node || !choice) {
    return { state: { ...currentState, activeDialog: null }, rulesTriggered: 0 };
  }

  let variables = currentState.variables;
  if (choice.setVariableId && choice.setVariableValue !== undefined) {
    variables = {
      ...variables,
      [choice.setVariableId]: choice.setVariableValue,
    };
  }

  if (choice.nextNodeId && dialog.nodes.some((n) => n.id === choice.nextNodeId)) {
    return {
      state: appendLog(
        {
          ...currentState,
          variables,
          activeDialog: { dialogId: dialog.id, currentNodeId: choice.nextNodeId },
        },
        `Gespräch „${dialog.name}“: „${choice.label}“`
      ),
      rulesTriggered: 0,
    };
  }

  const endedState = appendLog(
    {
      ...currentState,
      variables,
      activeDialog: null,
    },
    `Gespräch beendet: „${dialog.name}“`
  );

  return fireTrigger(game, endedState, {
    type: 'onDialogEnd',
    dialogId: dialog.id,
    lastNodeId: node.id,
  });
}

export function closeDialog(state: RuntimeState): RuntimeState {
  if (!state.activeDialog) return state;
  return { ...state, activeDialog: null };
}

export function setSimulatedClock(
  state: RuntimeState,
  isoString: string | null
): RuntimeState {
  return { ...state, simulatedNowIso: isoString };
}

export function setPlayAnywhereAnchor(
  state: RuntimeState,
  anchor: LatLng | null
): RuntimeState {
  return { ...state, playAnywhereAnchor: anchor };
}

export function tickTimers(
  game: GameDefinition,
  currentState: RuntimeState,
  deltaSeconds = 1
): RuntimeState {
  if (deltaSeconds <= 0 || currentState.status === 'finished') {
    return currentState;
  }

  const timers = game.timers ?? [];
  if (timers.length === 0) {
    return currentState;
  }

  let changed = false;
  const expiredIds: string[] = [];
  const nextTimerStates: Record<string, RuntimeTimerState> = { ...currentState.timerStates };

  for (const timer of timers) {
    const cur = nextTimerStates[timer.id];
    if (!cur || !cur.running) continue;
    changed = true;

    const nextRemaining = cur.remainingSeconds - deltaSeconds;
    const nextElapsed = cur.elapsedSeconds + deltaSeconds;

    if (nextRemaining <= 0) {
      expiredIds.push(timer.id);
      if (timer.mode === 'interval') {
        nextTimerStates[timer.id] = {
          running: true,
          remainingSeconds: Math.max(1, timer.durationSeconds),
          elapsedSeconds: nextElapsed,
        };
      } else {
        nextTimerStates[timer.id] = {
          running: false,
          remainingSeconds: 0,
          elapsedSeconds: nextElapsed,
        };
      }
    } else {
      nextTimerStates[timer.id] = {
        running: true,
        remainingSeconds: nextRemaining,
        elapsedSeconds: nextElapsed,
      };
    }
  }

  if (!changed) {
    return currentState;
  }

  let state: RuntimeState = {
    ...currentState,
    timerStates: nextTimerStates,
  };

  for (const timerId of expiredIds) {
    const timerName = timers.find((t) => t.id === timerId)?.name ?? timerId;
    state = appendLog(state, `Timer abgelaufen: „${timerName}“`);
    state = fireTrigger(game, state, { type: 'onTimerExpire', timerId }).state;
  }

  return state;
}

export function consumeAudioQueue(state: RuntimeState): RuntimeState {
  if (state.audioQueue.length === 0) {
    return state;
  }
  return {
    ...state,
    audioQueue: [],
  };
}

export function dismissCurrentMessage(state: RuntimeState): RuntimeState {
  if (state.messageQueue.length === 0) {
    return state;
  }
  return {
    ...state,
    messageQueue: state.messageQueue.slice(1),
  };
}

// Hilfsfunktionen für Player & Simulator
export function getVisibleItemsInZone(
  game: GameDefinition,
  state: RuntimeState,
  zoneId: string
): GameItem[] {
  return (game.items ?? []).filter((item) => {
    const st = state.itemStates[item.id];
    const loc = st ? st.location : item.location;
    const vis = st ? st.visible : item.visible;
    return vis && loc.type === 'zone' && loc.zoneId === zoneId;
  });
}

export function getInventoryItems(game: GameDefinition, state: RuntimeState): GameItem[] {
  return (game.items ?? []).filter((item) => state.inventoryItemIds.includes(item.id));
}

export function getVisibleCharactersInZone(
  game: GameDefinition,
  state: RuntimeState,
  zoneId: string
): GameCharacter[] {
  return (game.characters ?? []).filter((char) => {
    const st = state.characterStates[char.id];
    const currentZoneId = st ? st.zoneId : char.zoneId;
    const vis = st ? st.visible : char.visible;
    return vis && currentZoneId === zoneId;
  });
}

export function getUsableTargetItems(game: GameDefinition, state: RuntimeState): GameItem[] {
  const seen = new Set<string>();
  const result: GameItem[] = [];

  for (const item of getInventoryItems(game, state)) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      result.push(item);
    }
  }
  for (const zoneId of state.insideZoneIds) {
    for (const item of getVisibleItemsInZone(game, state, zoneId)) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        result.push(item);
      }
    }
  }
  return result;
}
