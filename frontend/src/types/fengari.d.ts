declare module 'fengari/src/fengaricore.js' {
  export type LuaString = Uint8Array;
  export function to_luastring(str: string, check?: boolean): LuaString;
  export function to_jsstring(str: LuaString): string;
}

declare module 'fengari/src/lua.js' {
  import type { LuaString } from 'fengari/src/fengaricore.js';

  export type LuaState = object;
  export type LuaJSFunction = (L: LuaState) => number;
  export type LuaHook = (L: LuaState, ar: object) => void;

  export const LUA_OK: number;
  export const LUA_TNIL: number;
  export const LUA_TNONE: number;
  export const LUA_TBOOLEAN: number;
  export const LUA_TNUMBER: number;
  export const LUA_TSTRING: number;
  export const LUA_TTABLE: number;
  export const LUA_TFUNCTION: number;
  export const LUA_MASKCOUNT: number;
  export const LUA_MULTRET: number;

  export function lua_close(L: LuaState): void;
  export function lua_gettop(L: LuaState): number;
  export function lua_settop(L: LuaState, idx: number): void;
  export function lua_pop(L: LuaState, n: number): void;
  export function lua_type(L: LuaState, idx: number): number;
  export function lua_typename(L: LuaState, tp: number): LuaString;
  export function lua_toboolean(L: LuaState, idx: number): boolean;
  export function lua_tonumber(L: LuaState, idx: number): number;
  export function lua_tojsstring(L: LuaState, idx: number): string | null;
  export function lua_pushnil(L: LuaState): void;
  export function lua_pushboolean(L: LuaState, b: boolean | number): void;
  export function lua_pushinteger(L: LuaState, n: number): void;
  export function lua_pushnumber(L: LuaState, n: number): void;
  export function lua_pushstring(L: LuaState, s: LuaString): LuaString;
  export function lua_pushjsclosure(L: LuaState, fn: LuaJSFunction, n: number): void;
  export function lua_newtable(L: LuaState): void;
  export function lua_createtable(L: LuaState, narr: number, nrec: number): void;
  export function lua_setfield(L: LuaState, idx: number, k: LuaString): void;
  export function lua_getfield(L: LuaState, idx: number, k: LuaString): number;
  export function lua_setglobal(L: LuaState, name: LuaString): void;
  export function lua_getglobal(L: LuaState, name: LuaString): number;
  export function lua_rawseti(L: LuaState, idx: number, n: number): void;
  export function lua_rawlen(L: LuaState, idx: number): number;
  export function lua_pcall(L: LuaState, nargs: number, nresults: number, errfunc: number): number;
  export function lua_sethook(L: LuaState, func: LuaHook | null, mask: number, count: number): void;
}

declare module 'fengari/src/lauxlib.js' {
  import type { LuaString } from 'fengari/src/fengaricore.js';
  import type { LuaJSFunction, LuaState } from 'fengari/src/lua.js';

  export function luaL_newstate(): LuaState;
  export function luaL_loadstring(L: LuaState, s: LuaString): number;
  export function luaL_requiref(
    L: LuaState,
    modname: LuaString,
    openf: LuaJSFunction,
    glb: boolean | number
  ): void;
  export function luaL_error(L: LuaState, fmt: LuaString, ...args: unknown[]): number;
}

declare module 'fengari/src/lbaselib.js' {
  import type { LuaJSFunction } from 'fengari/src/lua.js';
  export const luaopen_base: LuaJSFunction;
}

declare module 'fengari/src/ltablib.js' {
  import type { LuaJSFunction } from 'fengari/src/lua.js';
  export const luaopen_table: LuaJSFunction;
}

declare module 'fengari/src/lstrlib.js' {
  import type { LuaJSFunction } from 'fengari/src/lua.js';
  export const luaopen_string: LuaJSFunction;
}

declare module 'fengari/src/lmathlib.js' {
  import type { LuaJSFunction } from 'fengari/src/lua.js';
  export const luaopen_math: LuaJSFunction;
}

declare module 'fengari/src/lutf8lib.js' {
  import type { LuaJSFunction } from 'fengari/src/lua.js';
  export const luaopen_utf8: LuaJSFunction;
}
