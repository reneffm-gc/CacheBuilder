import { to_luastring } from 'fengari/src/fengaricore.js';
import * as lua from 'fengari/src/lua.js';
import type { LuaJSFunction, LuaState } from 'fengari/src/lua.js';
import * as lauxlib from 'fengari/src/lauxlib.js';
import { luaopen_base } from 'fengari/src/lbaselib.js';
import { luaopen_table } from 'fengari/src/ltablib.js';
import { luaopen_string } from 'fengari/src/lstrlib.js';
import { luaopen_math } from 'fengari/src/lmathlib.js';
import { luaopen_utf8 } from 'fengari/src/lutf8lib.js';
import {
  bearingDegrees,
  distanceToZoneMeters,
  formatGcCoordinates,
  getZoneCenter,
  haversineDistanceMeters,
  projectPoint,
} from './geo';
import type { RuntimeState } from './runtime';
import type {
  ActionDef,
  DialogDef,
  GameCharacter,
  GameDefinition,
  GameItem,
  GameTask,
  InputDef,
  MediaAsset,
  MinigameDef,
  QrCodeDef,
  TaskStatus,
  TimerDef,
  VariableDef,
  VariableValue,
  Zone,
} from './schema';

const MAX_INSTRUCTIONS = 100_000;
const HOOK_STEP = 2_000;
const MAX_EXECUTION_MS = 150;
const VALID_TASK_STATUSES: ReadonlySet<string> = new Set([
  'inactive',
  'active',
  'completed',
  'failed',
]);

const COMPAT_SHIMS_LUA = `
unpack = table.unpack
table.getn = function(t) return #t end
math.mod = math.fmod
`;

export interface LuaExecutionResult {
  ok: boolean;
  state: RuntimeState;
  returnValue?: unknown;
  logs: string[];
  error?: string;
}

export interface LuaConditionResult {
  result: boolean;
  error?: string;
}

function readLuaError(L: LuaState): string {
  const msg = lua.lua_tojsstring(L, -1);
  lua.lua_pop(L, 1);
  return msg || 'Unbekannter Lua-Fehler';
}

function cleanLuaErrorMessage(raw: string): string {
  return raw.replace(/^\[string "[^"]*"\]:/, 'Zeile ');
}

function createSandboxedState(): { L: LuaState; resetGuard: () => void } {
  const L = lauxlib.luaL_newstate();

  // Only load safe standard libraries (no io, os, package, debug, coroutine)
  const libs: Array<[string, LuaJSFunction]> = [
    ['_G', luaopen_base],
    ['table', luaopen_table],
    ['string', luaopen_string],
    ['math', luaopen_math],
    ['utf8', luaopen_utf8],
  ];
  for (const [name, opener] of libs) {
    lauxlib.luaL_requiref(L, to_luastring(name), opener, 1);
    lua.lua_pop(L, 1);
  }

  // Strip unsafe base globals
  for (const name of ['dofile', 'loadfile', 'load', 'collectgarbage', 'module', 'require']) {
    lua.lua_pushnil(L);
    lua.lua_setglobal(L, to_luastring(name));
  }

  // Lua 5.1 compatibility shims (helpful for Wherigo/Urwigo authors)
  if (lauxlib.luaL_loadstring(L, to_luastring(COMPAT_SHIMS_LUA)) === lua.LUA_OK) {
    lua.lua_pcall(L, 0, 0, 0);
  } else {
    lua.lua_pop(L, 1);
  }

  let steps = 0;
  let startedAt = Date.now();
  const hook = (state: LuaState) => {
    steps += HOOK_STEP;
    if (steps > MAX_INSTRUCTIONS || Date.now() - startedAt > MAX_EXECUTION_MS) {
      lauxlib.luaL_error(
        state,
        to_luastring('Lua-Ausführungslimit überschritten (mögliche Endlosschleife)')
      );
    }
  };
  lua.lua_sethook(L, hook, lua.LUA_MASKCOUNT, HOOK_STEP);

  const resetGuard = () => {
    steps = 0;
    startedAt = Date.now();
  };

  return { L, resetGuard };
}

function readArgString(L: LuaState, idx: number): string | null {
  const tp = lua.lua_type(L, idx);
  if (tp === lua.LUA_TNONE || tp === lua.LUA_TNIL) return null;
  if (tp === lua.LUA_TSTRING) return lua.lua_tojsstring(L, idx);
  if (tp === lua.LUA_TNUMBER) return String(lua.lua_tonumber(L, idx));
  if (tp === lua.LUA_TBOOLEAN) return lua.lua_toboolean(L, idx) ? 'true' : 'false';
  return null;
}

function readArgNumber(L: LuaState, idx: number): number | null {
  const tp = lua.lua_type(L, idx);
  if (tp === lua.LUA_TNUMBER) {
    const n = lua.lua_tonumber(L, idx);
    return Number.isFinite(n) ? n : null;
  }
  if (tp === lua.LUA_TSTRING) {
    const raw = lua.lua_tojsstring(L, idx);
    if (raw === null) return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function readArgOptionalBoolean(L: LuaState, idx: number): boolean | undefined {
  const tp = lua.lua_type(L, idx);
  if (tp === lua.LUA_TNONE || tp === lua.LUA_TNIL) return undefined;
  return lua.lua_toboolean(L, idx);
}

function readLuaValue(L: LuaState, idx: number): unknown {
  const tp = lua.lua_type(L, idx);
  switch (tp) {
    case lua.LUA_TNONE:
    case lua.LUA_TNIL:
      return null;
    case lua.LUA_TBOOLEAN:
      return lua.lua_toboolean(L, idx);
    case lua.LUA_TNUMBER:
      return lua.lua_tonumber(L, idx);
    case lua.LUA_TSTRING:
      return lua.lua_tojsstring(L, idx);
    default:
      return undefined;
  }
}

function formatLuaArgForLog(L: LuaState, idx: number): string {
  const tp = lua.lua_type(L, idx);
  switch (tp) {
    case lua.LUA_TNIL:
    case lua.LUA_TNONE:
      return 'nil';
    case lua.LUA_TBOOLEAN:
      return lua.lua_toboolean(L, idx) ? 'true' : 'false';
    case lua.LUA_TNUMBER:
      return String(lua.lua_tonumber(L, idx));
    case lua.LUA_TSTRING:
      return lua.lua_tojsstring(L, idx) ?? '';
    default:
      return `[${lua.lua_tojsstring(L, idx) ?? 'value'}]`;
  }
}

function pushNumber(L: LuaState, n: number): void {
  if (Number.isInteger(n) && Number.isSafeInteger(n) && !Object.is(n, -0)) {
    lua.lua_pushinteger(L, n);
  } else {
    lua.lua_pushnumber(L, n);
  }
}

function pushJSValue(L: LuaState, value: VariableValue | null | undefined): void {
  if (value === null || value === undefined) {
    lua.lua_pushnil(L);
  } else if (typeof value === 'boolean') {
    lua.lua_pushboolean(L, value);
  } else if (typeof value === 'number') {
    pushNumber(L, value);
  } else {
    lua.lua_pushstring(L, to_luastring(String(value)));
  }
}

function pushLatLng(L: LuaState, pos: { lat: number; lng: number } | null): void {
  if (!pos) {
    lua.lua_pushnil(L);
    return;
  }
  lua.lua_createtable(L, 0, 2);
  lua.lua_pushnumber(L, pos.lat);
  lua.lua_setfield(L, -2, to_luastring('lat'));
  lua.lua_pushnumber(L, pos.lng);
  lua.lua_setfield(L, -2, to_luastring('lng'));
}

function setTableFn(L: LuaState, tableIdx: number, name: string, fn: LuaJSFunction): void {
  lua.lua_pushjsclosure(L, fn, 0);
  const absIdx = tableIdx < 0 ? tableIdx - 1 : tableIdx;
  lua.lua_setfield(L, absIdx, to_luastring(name));
}

function resolveByIdOrName<T extends { id: string }>(
  list: T[] | undefined,
  ref: string | null,
  getNames: (entry: T) => Array<string | undefined>
): T | undefined {
  if (!list || !ref) return undefined;
  const exact = list.find((item) => item.id === ref);
  if (exact) return exact;
  const lower = ref.trim().toLowerCase();
  return list.find((item) =>
    getNames(item).some((n) => n !== undefined && n.trim().toLowerCase() === lower)
  );
}

const resolveVariable = (game: GameDefinition, ref: string | null): VariableDef | undefined =>
  resolveByIdOrName(game.variables, ref, (v) => [v.name]);

const resolveZone = (game: GameDefinition, ref: string | null): Zone | undefined =>
  resolveByIdOrName(game.zones, ref, (z) => [z.name]);

const resolveItem = (game: GameDefinition, ref: string | null): GameItem | undefined =>
  resolveByIdOrName(game.items, ref, (i) => [i.name]);

const resolveCharacter = (game: GameDefinition, ref: string | null): GameCharacter | undefined =>
  resolveByIdOrName(game.characters, ref, (c) => [c.name]);

const resolveTask = (game: GameDefinition, ref: string | null): GameTask | undefined =>
  resolveByIdOrName(game.tasks, ref, (t) => [t.title]);

const resolveTimer = (game: GameDefinition, ref: string | null): TimerDef | undefined =>
  resolveByIdOrName(game.timers, ref, (t) => [t.name]);

const resolveInput = (game: GameDefinition, ref: string | null): InputDef | undefined =>
  resolveByIdOrName(game.inputs, ref, (i) => [i.name]);

const resolveMinigame = (game: GameDefinition, ref: string | null): MinigameDef | undefined =>
  resolveByIdOrName(game.minigames, ref, (m) => [m.name]);

const resolveDialog = (game: GameDefinition, ref: string | null): DialogDef | undefined =>
  resolveByIdOrName(game.dialogs, ref, (d) => [d.name]);

const resolveMedia = (game: GameDefinition, ref: string | null): MediaAsset | undefined =>
  resolveByIdOrName(game.media, ref, (m) => [m.label]);

const resolveQr = (game: GameDefinition, ref: string | null): QrCodeDef | undefined =>
  resolveByIdOrName(game.qrCodes, ref, (q) => [q.label, q.code]);

function coerceVariableValue(def: VariableDef | undefined, raw: unknown): VariableValue | null {
  if (raw === null || raw === undefined) return null;
  if (def) {
    if (def.type === 'boolean') return Boolean(raw);
    if (def.type === 'number') {
      const n = Number(raw);
      return Number.isNaN(n) ? 0 : n;
    }
    return String(raw);
  }
  if (typeof raw === 'boolean' || typeof raw === 'number' || typeof raw === 'string') {
    return raw;
  }
  return null;
}

interface BridgeContext {
  game: GameDefinition;
  getState: () => RuntimeState;
  setState: (next: RuntimeState) => void;
  dispatch: (action: ActionDef) => void;
  readOnly: boolean;
  logs: string[];
}

function registerBridge(L: LuaState, ctx: BridgeContext): void {
  const assertWritable = (fnState: LuaState) => {
    if (ctx.readOnly) {
      lauxlib.luaL_error(
        fnState,
        to_luastring('Zustandsänderungen sind in einer Lua-Bedingung nicht erlaubt')
      );
    }
  };

  // Override print() to collect logs safely
  lua.lua_pushjsclosure(
    L,
    (fnL) => {
      const count = lua.lua_gettop(fnL);
      const parts: string[] = [];
      for (let i = 1; i <= count; i++) {
        parts.push(formatLuaArgForLog(fnL, i));
      }
      ctx.logs.push(parts.join('\t'));
      return 0;
    },
    0
  );
  lua.lua_setglobal(L, to_luastring('print'));

  // Build global `cb` table
  lua.lua_newtable(L);

  // cb.player
  pushLatLng(L, ctx.getState().playerPosition);
  lua.lua_setfield(L, -2, to_luastring('player'));

  // --- Variables ---
  setTableFn(L, -1, 'getVar', (fnL) => {
    const key = readArgString(fnL, 1);
    if (!key) {
      lua.lua_pushnil(fnL);
      return 1;
    }
    const def = resolveVariable(ctx.game, key);
    const st = ctx.getState();
    const val = def ? st.variables[def.id] : st.variables[key];
    pushJSValue(fnL, val);
    return 1;
  });

  setTableFn(L, -1, 'setVar', (fnL) => {
    assertWritable(fnL);
    const key = readArgString(fnL, 1);
    if (!key) return 0;
    const def = resolveVariable(ctx.game, key);
    const raw = readLuaValue(fnL, 2);
    const coerced = coerceVariableValue(def, raw);
    if (coerced === null) return 0;
    const st = ctx.getState();
    const targetId = def ? def.id : key;
    ctx.setState({
      ...st,
      variables: {
        ...st.variables,
        [targetId]: coerced,
      },
    });
    return 0;
  });

  setTableFn(L, -1, 'incVar', (fnL) => {
    assertWritable(fnL);
    const key = readArgString(fnL, 1);
    if (!key) {
      lua.lua_pushnil(fnL);
      return 1;
    }
    const delta = readArgNumber(fnL, 2) ?? 1;
    const def = resolveVariable(ctx.game, key);
    const st = ctx.getState();
    const targetId = def ? def.id : key;
    const current = Number(st.variables[targetId] ?? 0);
    const nextVal = (Number.isNaN(current) ? 0 : current) + delta;
    ctx.setState({
      ...st,
      variables: {
        ...st.variables,
        [targetId]: nextVal,
      },
    });
    pushNumber(fnL, nextVal);
    return 1;
  });

  // --- Player & Geo ---
  setTableFn(L, -1, 'getPosition', (fnL) => {
    pushLatLng(fnL, ctx.getState().playerPosition);
    return 1;
  });

  setTableFn(L, -1, 'distance', (fnL) => {
    const lat1 = readArgNumber(fnL, 1);
    const lng1 = readArgNumber(fnL, 2);
    const lat2 = readArgNumber(fnL, 3);
    const lng2 = readArgNumber(fnL, 4);
    if (lat1 === null || lng1 === null || lat2 === null || lng2 === null) {
      lua.lua_pushnil(fnL);
      return 1;
    }
    lua.lua_pushnumber(
      fnL,
      haversineDistanceMeters({ lat: lat1, lng: lng1 }, { lat: lat2, lng: lng2 })
    );
    return 1;
  });

  setTableFn(L, -1, 'bearing', (fnL) => {
    const lat1 = readArgNumber(fnL, 1);
    const lng1 = readArgNumber(fnL, 2);
    const lat2 = readArgNumber(fnL, 3);
    const lng2 = readArgNumber(fnL, 4);
    if (lat1 === null || lng1 === null || lat2 === null || lng2 === null) {
      lua.lua_pushnil(fnL);
      return 1;
    }
    lua.lua_pushnumber(fnL, bearingDegrees({ lat: lat1, lng: lng1 }, { lat: lat2, lng: lng2 }));
    return 1;
  });

  setTableFn(L, -1, 'project', (fnL) => {
    const lat = readArgNumber(fnL, 1);
    const lng = readArgNumber(fnL, 2);
    const dist = readArgNumber(fnL, 3);
    const bearing = readArgNumber(fnL, 4);
    if (lat === null || lng === null || dist === null || bearing === null) {
      lua.lua_pushnil(fnL);
      return 1;
    }
    pushLatLng(fnL, projectPoint({ lat, lng }, dist, bearing));
    return 1;
  });

  setTableFn(L, -1, 'formatCoords', (fnL) => {
    const lat = readArgNumber(fnL, 1);
    const lng = readArgNumber(fnL, 2);
    if (lat === null || lng === null) {
      lua.lua_pushnil(fnL);
      return 1;
    }
    lua.lua_pushstring(fnL, to_luastring(formatGcCoordinates({ lat, lng })));
    return 1;
  });

  setTableFn(L, -1, 'distanceToZone', (fnL) => {
    const zone = resolveZone(ctx.game, readArgString(fnL, 1));
    const pos = ctx.getState().playerPosition;
    if (!zone || !pos) {
      lua.lua_pushnil(fnL);
      return 1;
    }
    lua.lua_pushnumber(fnL, distanceToZoneMeters(pos, zone));
    return 1;
  });

  setTableFn(L, -1, 'getZoneCenter', (fnL) => {
    const zone = resolveZone(ctx.game, readArgString(fnL, 1));
    if (!zone) {
      lua.lua_pushnil(fnL);
      return 1;
    }
    pushLatLng(fnL, getZoneCenter(zone));
    return 1;
  });

  // --- Zones ---
  setTableFn(L, -1, 'inZone', (fnL) => {
    const zone = resolveZone(ctx.game, readArgString(fnL, 1));
    lua.lua_pushboolean(fnL, zone ? ctx.getState().insideZoneIds.includes(zone.id) : false);
    return 1;
  });

  setTableFn(L, -1, 'zoneVisited', (fnL) => {
    const zone = resolveZone(ctx.game, readArgString(fnL, 1));
    lua.lua_pushboolean(fnL, zone ? ctx.getState().visitedZoneIds.includes(zone.id) : false);
    return 1;
  });

  setTableFn(L, -1, 'isZoneActive', (fnL) => {
    const zone = resolveZone(ctx.game, readArgString(fnL, 1));
    if (!zone) {
      lua.lua_pushboolean(fnL, false);
      return 1;
    }
    const zState = ctx.getState().zoneStates[zone.id];
    lua.lua_pushboolean(fnL, zState ? zState.active : zone.active);
    return 1;
  });

  setTableFn(L, -1, 'isZoneVisible', (fnL) => {
    const zone = resolveZone(ctx.game, readArgString(fnL, 1));
    if (!zone) {
      lua.lua_pushboolean(fnL, false);
      return 1;
    }
    const zState = ctx.getState().zoneStates[zone.id];
    lua.lua_pushboolean(fnL, zState ? zState.visible : zone.visible);
    return 1;
  });

  setTableFn(L, -1, 'setZone', (fnL) => {
    assertWritable(fnL);
    const zone = resolveZone(ctx.game, readArgString(fnL, 1));
    if (!zone) return 0;
    const active = readArgOptionalBoolean(fnL, 2);
    const visible = readArgOptionalBoolean(fnL, 3);
    ctx.dispatch({ type: 'setZoneState', zoneId: zone.id, active, visible });
    return 0;
  });

  // --- Items & Characters ---
  setTableFn(L, -1, 'hasItem', (fnL) => {
    const item = resolveItem(ctx.game, readArgString(fnL, 1));
    lua.lua_pushboolean(fnL, item ? ctx.getState().inventoryItemIds.includes(item.id) : false);
    return 1;
  });

  setTableFn(L, -1, 'giveItem', (fnL) => {
    assertWritable(fnL);
    const item = resolveItem(ctx.game, readArgString(fnL, 1));
    if (!item) return 0;
    ctx.dispatch({ type: 'giveItem', itemId: item.id });
    return 0;
  });

  setTableFn(L, -1, 'removeItem', (fnL) => {
    assertWritable(fnL);
    const item = resolveItem(ctx.game, readArgString(fnL, 1));
    if (!item) return 0;
    ctx.dispatch({
      type: 'moveItem',
      itemId: item.id,
      location: { type: 'hidden' },
      visible: false,
    });
    return 0;
  });

  setTableFn(L, -1, 'moveItemToZone', (fnL) => {
    assertWritable(fnL);
    const item = resolveItem(ctx.game, readArgString(fnL, 1));
    const zone = resolveZone(ctx.game, readArgString(fnL, 2));
    if (!item || !zone) return 0;
    const visible = readArgOptionalBoolean(fnL, 3);
    ctx.dispatch({
      type: 'moveItem',
      itemId: item.id,
      location: { type: 'zone', zoneId: zone.id },
      visible: visible !== undefined ? visible : true,
    });
    return 0;
  });

  setTableFn(L, -1, 'moveCharacter', (fnL) => {
    assertWritable(fnL);
    const ch = resolveCharacter(ctx.game, readArgString(fnL, 1));
    if (!ch) return 0;
    const zoneRef = readArgString(fnL, 2);
    const zone = zoneRef ? resolveZone(ctx.game, zoneRef) : undefined;
    const visible = readArgOptionalBoolean(fnL, 3);
    ctx.dispatch({
      type: 'moveCharacter',
      characterId: ch.id,
      zoneId: zone?.id,
      visible,
    });
    return 0;
  });

  // --- Tasks, Timers, Inputs, Minigames, QR ---
  setTableFn(L, -1, 'getTaskStatus', (fnL) => {
    const task = resolveTask(ctx.game, readArgString(fnL, 1));
    if (!task) {
      lua.lua_pushnil(fnL);
      return 1;
    }
    const status = ctx.getState().taskStates[task.id] ?? task.status;
    lua.lua_pushstring(fnL, to_luastring(status));
    return 1;
  });

  setTableFn(L, -1, 'setTask', (fnL) => {
    assertWritable(fnL);
    const task = resolveTask(ctx.game, readArgString(fnL, 1));
    const status = readArgString(fnL, 2);
    if (!task || !status || !VALID_TASK_STATUSES.has(status)) return 0;
    ctx.dispatch({ type: 'setTaskStatus', taskId: task.id, status: status as TaskStatus });
    return 0;
  });

  const bindTimerCmd = (name: string, command: 'start' | 'stop' | 'reset') => {
    setTableFn(L, -1, name, (fnL) => {
      assertWritable(fnL);
      const timer = resolveTimer(ctx.game, readArgString(fnL, 1));
      if (!timer) return 0;
      ctx.dispatch({ type: 'controlTimer', timerId: timer.id, command });
      return 0;
    });
  };
  bindTimerCmd('startTimer', 'start');
  bindTimerCmd('stopTimer', 'stop');
  bindTimerCmd('resetTimer', 'reset');

  setTableFn(L, -1, 'isTimerRunning', (fnL) => {
    const timer = resolveTimer(ctx.game, readArgString(fnL, 1));
    lua.lua_pushboolean(
      fnL,
      timer ? Boolean(ctx.getState().timerStates[timer.id]?.running) : false
    );
    return 1;
  });

  setTableFn(L, -1, 'getLastAnswer', (fnL) => {
    const inp = resolveInput(ctx.game, readArgString(fnL, 1));
    if (!inp) {
      lua.lua_pushnil(fnL);
      return 1;
    }
    const ans = ctx.getState().lastInputAnswers[inp.id];
    if (ans === undefined) {
      lua.lua_pushnil(fnL);
    } else {
      lua.lua_pushstring(fnL, to_luastring(ans));
    }
    return 1;
  });

  setTableFn(L, -1, 'isMinigameSolved', (fnL) => {
    const mg = resolveMinigame(ctx.game, readArgString(fnL, 1));
    lua.lua_pushboolean(fnL, mg ? ctx.getState().solvedMinigameIds.includes(mg.id) : false);
    return 1;
  });

  setTableFn(L, -1, 'hasScannedQr', (fnL) => {
    const qr = resolveQr(ctx.game, readArgString(fnL, 1));
    lua.lua_pushboolean(fnL, qr ? ctx.getState().scannedQrIds.includes(qr.id) : false);
    return 1;
  });

  // --- UI / Game actions ---
  setTableFn(L, -1, 'showMessage', (fnL) => {
    assertWritable(fnL);
    const title = readArgString(fnL, 1) ?? '';
    const text = readArgString(fnL, 2) ?? '';
    const media = resolveMedia(ctx.game, readArgString(fnL, 3));
    ctx.dispatch({ type: 'showMessage', title, text, mediaId: media?.id });
    return 0;
  });

  setTableFn(L, -1, 'addNote', (fnL) => {
    assertWritable(fnL);
    const title = readArgString(fnL, 1) ?? '';
    const text = readArgString(fnL, 2) ?? '';
    ctx.dispatch({ type: 'addNote', title, text });
    return 0;
  });

  setTableFn(L, -1, 'showInput', (fnL) => {
    assertWritable(fnL);
    const inp = resolveInput(ctx.game, readArgString(fnL, 1));
    if (!inp) return 0;
    ctx.dispatch({ type: 'showInput', inputId: inp.id });
    return 0;
  });

  setTableFn(L, -1, 'openMinigame', (fnL) => {
    assertWritable(fnL);
    const mg = resolveMinigame(ctx.game, readArgString(fnL, 1));
    if (!mg) return 0;
    ctx.dispatch({ type: 'openMinigame', minigameId: mg.id });
    return 0;
  });

  setTableFn(L, -1, 'startDialog', (fnL) => {
    assertWritable(fnL);
    const dlg = resolveDialog(ctx.game, readArgString(fnL, 1));
    if (!dlg) return 0;
    ctx.dispatch({ type: 'startDialog', dialogId: dlg.id });
    return 0;
  });

  setTableFn(L, -1, 'playAudio', (fnL) => {
    assertWritable(fnL);
    const media = resolveMedia(ctx.game, readArgString(fnL, 1));
    if (!media || media.kind !== 'audio') return 0;
    ctx.dispatch({ type: 'playAudio', mediaId: media.id });
    return 0;
  });

  setTableFn(L, -1, 'finishGame', (fnL) => {
    assertWritable(fnL);
    const title = readArgString(fnL, 1) ?? 'Geschafft!';
    const message = readArgString(fnL, 2) ?? '';
    const finalCoordinates = readArgString(fnL, 3) ?? undefined;
    ctx.dispatch({ type: 'finishGame', title, message, finalCoordinates });
    return 0;
  });

  setTableFn(L, -1, 'log', (fnL) => {
    const text = formatLuaArgForLog(fnL, 1);
    ctx.logs.push(text);
    return 0;
  });

  // --- Time ---
  setTableFn(L, -1, 'now', (fnL) => {
    const simIso = ctx.getState().simulatedNowIso;
    const now = simIso ? new Date(simIso) : new Date();
    lua.lua_createtable(fnL, 0, 7);
    const fields: Array<[string, number]> = [
      ['year', now.getFullYear()],
      ['month', now.getMonth() + 1],
      ['day', now.getDate()],
      ['hour', now.getHours()],
      ['min', now.getMinutes()],
      ['sec', now.getSeconds()],
      ['wday', now.getDay()],
    ];
    for (const [k, v] of fields) {
      lua.lua_pushnumber(fnL, v);
      lua.lua_setfield(fnL, -2, to_luastring(k));
    }
    return 1;
  });

  lua.lua_setglobal(L, to_luastring('cb'));
}

export function validateLuaSyntax(
  code: string,
  mode: 'chunk' | 'expression' = 'chunk'
): { ok: true } | { ok: false; error: string } {
  const trimmed = code.trim();
  if (!trimmed) {
    return mode === 'chunk'
      ? { ok: true }
      : { ok: false, error: 'Bitte gib einen Lua-Ausdruck ein.' };
  }

  const L = lauxlib.luaL_newstate();
  try {
    if (mode === 'expression') {
      const exprStatus = lauxlib.luaL_loadstring(L, to_luastring(`return (\n${code}\n)`));
      if (exprStatus === lua.LUA_OK) {
        return { ok: true };
      }
      lua.lua_pop(L, 1);
    }

    const chunkStatus = lauxlib.luaL_loadstring(L, to_luastring(code));
    if (chunkStatus === lua.LUA_OK) {
      return { ok: true };
    }
    return { ok: false, error: cleanLuaErrorMessage(readLuaError(L)) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  } finally {
    lua.lua_close(L);
  }
}

export function evaluateLuaCondition(
  game: GameDefinition,
  state: RuntimeState,
  code: string
): LuaConditionResult {
  if (!code.trim()) {
    return { result: false };
  }

  const { L, resetGuard } = createSandboxedState();
  const logs: string[] = [];
  const ctx: BridgeContext = {
    game,
    getState: () => state,
    setState: () => {
      // Read-only in conditions
    },
    dispatch: () => {
      // Read-only in conditions
    },
    readOnly: true,
    logs,
  };

  try {
    registerBridge(L, ctx);

    if (game.luaScript?.trim()) {
      resetGuard();
      const loadGlobal = lauxlib.luaL_loadstring(L, to_luastring(game.luaScript));
      if (loadGlobal !== lua.LUA_OK) {
        return { result: false, error: cleanLuaErrorMessage(readLuaError(L)) };
      }
      if (lua.lua_pcall(L, 0, 0, 0) !== lua.LUA_OK) {
        return { result: false, error: cleanLuaErrorMessage(readLuaError(L)) };
      }
    }

    resetGuard();
    // Try as expression first (`return (<expr>)`), then fall back to chunk
    let loaded = lauxlib.luaL_loadstring(L, to_luastring(`return (\n${code}\n)`));
    if (loaded !== lua.LUA_OK) {
      lua.lua_pop(L, 1);
      loaded = lauxlib.luaL_loadstring(L, to_luastring(code));
      if (loaded !== lua.LUA_OK) {
        return { result: false, error: cleanLuaErrorMessage(readLuaError(L)) };
      }
    }

    const baseTop = lua.lua_gettop(L) - 1;
    if (lua.lua_pcall(L, 0, 1, 0) !== lua.LUA_OK) {
      return { result: false, error: cleanLuaErrorMessage(readLuaError(L)) };
    }
    const result = lua.lua_gettop(L) > baseTop ? lua.lua_toboolean(L, -1) : false;
    return { result: Boolean(result) };
  } catch (err) {
    return { result: false, error: err instanceof Error ? err.message : String(err) };
  } finally {
    lua.lua_close(L);
  }
}

export function executeLuaScript(
  game: GameDefinition,
  initialState: RuntimeState,
  code: string,
  dispatchAction: (state: RuntimeState, action: ActionDef) => RuntimeState,
  options?: { globalScript?: string; label?: string }
): LuaExecutionResult {
  const logs: string[] = [];
  if (!code.trim()) {
    return { ok: true, state: initialState, logs };
  }

  let currentState = initialState;
  const { L, resetGuard } = createSandboxedState();
  const ctx: BridgeContext = {
    game,
    getState: () => currentState,
    setState: (next) => {
      currentState = next;
    },
    dispatch: (action) => {
      currentState = dispatchAction(currentState, action);
    },
    readOnly: false,
    logs,
  };

  try {
    registerBridge(L, ctx);

    const globalScript = options?.globalScript !== undefined ? options.globalScript : game.luaScript;
    if (globalScript?.trim()) {
      resetGuard();
      const loadGlobal = lauxlib.luaL_loadstring(L, to_luastring(globalScript));
      if (loadGlobal !== lua.LUA_OK) {
        return {
          ok: false,
          state: currentState,
          logs,
          error: cleanLuaErrorMessage(readLuaError(L)),
        };
      }
      if (lua.lua_pcall(L, 0, 0, 0) !== lua.LUA_OK) {
        return {
          ok: false,
          state: currentState,
          logs,
          error: cleanLuaErrorMessage(readLuaError(L)),
        };
      }
    }

    resetGuard();
    const loaded = lauxlib.luaL_loadstring(L, to_luastring(code));
    if (loaded !== lua.LUA_OK) {
      return {
        ok: false,
        state: currentState,
        logs,
        error: cleanLuaErrorMessage(readLuaError(L)),
      };
    }

    const baseTop = lua.lua_gettop(L) - 1;
    if (lua.lua_pcall(L, 0, 1, 0) !== lua.LUA_OK) {
      return {
        ok: false,
        state: currentState,
        logs,
        error: cleanLuaErrorMessage(readLuaError(L)),
      };
    }
    const returnValue = lua.lua_gettop(L) > baseTop ? readLuaValue(L, -1) : undefined;
    return {
      ok: true,
      state: currentState,
      returnValue,
      logs,
    };
  } catch (err) {
    return {
      ok: false,
      state: currentState,
      logs,
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    lua.lua_close(L);
  }
}
