import { describe, expect, it } from 'vitest';
import { analyzeGameFlow } from '../flowAnalysis';
import { evaluateLuaCondition, validateLuaSyntax } from '../luaEngine';
import { buildReviewerPlainText } from '../reviewerDoc';
import {
  scanQrCode,
  startGame,
  submitInputAnswer,
  testRunLua,
  updatePosition,
} from '../runtime';
import { createEmptyGame, type GameDefinition } from '../schema';

function makeTestGame(): GameDefinition {
  const game = createEmptyGame('Lua Testspiel');
  game.zones = [
    {
      id: 'zone_start',
      name: 'Marktplatz',
      description: 'Startzone',
      shape: {
        type: 'circle',
        center: { lat: 51.3127, lng: 9.4797 },
        radiusMeters: 30,
      },
      active: true,
      visible: true,
      showOnMap: true,
    },
    {
      id: 'zone_secret',
      name: 'Geheimzone',
      description: 'Versteckt',
      shape: {
        type: 'circle',
        center: { lat: 51.315, lng: 9.482 },
        radiusMeters: 25,
      },
      active: false,
      visible: false,
      showOnMap: true,
    },
  ];
  game.variables = [
    { id: 'var_score', name: 'Punkte', type: 'number', initialValue: 0 },
    { id: 'var_flag', name: 'Freigeschaltet', type: 'boolean', initialValue: false },
    { id: 'var_code', name: 'CodeText', type: 'string', initialValue: '' },
  ];
  game.items = [
    {
      id: 'item_key',
      name: 'Messingschlüssel',
      description: 'Alt',
      location: { type: 'hidden' },
      visible: false,
      commands: [],
    },
  ];
  game.tasks = [
    {
      id: 'task_1',
      title: 'Rätsel lösen',
      description: 'Finde den Code',
      status: 'active',
    },
  ];
  game.timers = [
    {
      id: 'timer_1',
      name: 'Countdown',
      durationSeconds: 60,
      mode: 'countdown',
    },
  ];
  game.qrCodes = [
    {
      id: 'qr_1',
      label: 'Tafel',
      code: 'CB-TEST',
      description: 'Am Tor',
    },
  ];
  game.inputs = [
    {
      id: 'inp_1',
      name: 'Passwort',
      prompt: 'Wie lautet das Wort?',
      inputType: 'text',
      choices: [],
    },
  ];
  game.luaScript = `
    function bonusPoints(x)
      return x * 2
    end
    function isEnoughPoints()
      return cb.getVar("punkte") >= 10
    end
  `;
  return game;
}

describe('luaEngine', () => {
  it('validates Lua chunk and expression syntax', () => {
    expect(validateLuaSyntax('', 'chunk').ok).toBe(true);
    expect(validateLuaSyntax('local x = 1 + 2', 'chunk').ok).toBe(true);
    expect(validateLuaSyntax('local x =', 'chunk').ok).toBe(false);

    expect(validateLuaSyntax('', 'expression').ok).toBe(false);
    expect(validateLuaSyntax('cb.getVar("punkte") >= 10', 'expression').ok).toBe(true);
    expect(validateLuaSyntax('local a = 5\nreturn a == 5', 'expression').ok).toBe(true);
    expect(validateLuaSyntax('if true then', 'expression').ok).toBe(false);
  });

  it('supports global luaScript helpers, variable get/set/inc by ID, name, and ad-hoc keys', () => {
    const game = makeTestGame();
    let state = startGame(game);

    const res = testRunLua(
      game,
      state,
      `
      cb.setVar("var_score", bonusPoints(4))
      local after = cb.incVar("PUNKTE", 3)
      cb.setVar("freigeschaltet", true)
      cb.setVar("CodeText", "OK-" .. tostring(after))
      cb.setVar("adhoc_val", 99)
      print("score=" .. tostring(after))
      return after
      `
    );

    expect(res.ok).toBe(true);
    expect(res.returnValue).toBe(11);
    expect(res.state.variables.var_score).toBe(11);
    expect(res.state.variables.var_flag).toBe(true);
    expect(res.state.variables.var_code).toBe('OK-11');
    expect(res.state.variables.adhoc_val).toBe(99);
    expect(res.logs).toEqual(['score=11']);
    expect(res.state.eventLog.some((e) => e.text === 'Lua: score=11')).toBe(true);
  });

  it('evaluates luaCondition as expression and multi-line block and enforces read-only mode', () => {
    const game = makeTestGame();
    let state = startGame(game);
    state = { ...state, variables: { ...state.variables, var_score: 12 } };

    expect(evaluateLuaCondition(game, state, 'isEnoughPoints()').result).toBe(true);
    expect(evaluateLuaCondition(game, state, 'cb.getVar("punkte") > 20').result).toBe(false);
    expect(
      evaluateLuaCondition(game, state, 'local s = cb.getVar("punkte")\nreturn s == 12').result
    ).toBe(true);

    // Read-only enforcement: mutating inside condition must fail and return false
    const mutAttempt = evaluateLuaCondition(game, state, 'cb.setVar("punkte", 999); return true');
    expect(mutAttempt.result).toBe(false);
    expect(mutAttempt.error).toContain('nicht erlaubt');
  });

  it('provides geo helpers (distance, bearing, project, formatCoords, distanceToZone, getZoneCenter)', () => {
    const game = makeTestGame();
    let state = startGame(game);
    state = updatePosition(game, state, { lat: 51.3127, lng: 9.4797 });

    const res = testRunLua(
      game,
      state,
      `
      local d = cb.distance(51.3127, 9.4797, 51.3136, 9.4797)
      local b = cb.bearing(51.0, 9.0, 51.01, 9.0)
      local p = cb.project(51.3127, 9.4797, 100, 0)
      local fmt = cb.formatCoords(p.lat, p.lng)
      local dz = cb.distanceToZone("Geheimzone")
      local c = cb.getZoneCenter("Marktplatz")
      cb.setVar("dist", math.floor(d + 0.5))
      cb.setVar("bear", math.floor(b + 0.5))
      cb.setVar("fmt", fmt)
      cb.setVar("dz", math.floor(dz + 0.5))
      cb.setVar("clat", c.lat)
      return p.lat > 51.313
      `
    );

    expect(res.ok).toBe(true);
    expect(res.returnValue).toBe(true);
    expect(Number(res.state.variables.dist)).toBeGreaterThan(95);
    expect(Number(res.state.variables.dist)).toBeLessThan(105);
    expect(res.state.variables.bear).toBe(0);
    expect(String(res.state.variables.fmt)).toMatch(/^N 51° \d{2}\.\d{3} E 009° \d{2}\.\d{3}$/);
    expect(Number(res.state.variables.dz)).toBeGreaterThan(200);
    expect(res.state.variables.clat).toBe(51.3127);
  });

  it('executes game actions via cb.* bridge including finishGame with dynamic coords', () => {
    const game = makeTestGame();
    let state = startGame(game);

    const res = testRunLua(
      game,
      state,
      `
      cb.showMessage("Hallo", "Willkommen")
      cb.addNote("Hinweis", "Merke 42")
      cb.setZone("Geheimzone", true, true)
      cb.giveItem("Messingschlüssel")
      cb.setTask("Rätsel lösen", "completed")
      cb.startTimer("Countdown")
      local target = cb.project(51.3127, 9.4797, 50, 90)
      cb.finishGame("Final", "Abgeholt!", cb.formatCoords(target.lat, target.lng))
      `
    );

    expect(res.ok).toBe(true);
    expect(res.state.messageQueue).toHaveLength(1);
    expect(res.state.notes).toHaveLength(1);
    expect(res.state.zoneStates.zone_secret).toEqual({ active: true, visible: true });
    expect(res.state.inventoryItemIds).toEqual(['item_key']);
    expect(res.state.taskStates.task_1).toBe('completed');
    expect(res.state.timerStates.timer_1.running).toBe(true);
    expect(res.state.status).toBe('finished');
    expect(res.state.finishInfo?.finalCoordinates).toMatch(/^N 51° /);

    const afterRemove = testRunLua(game, res.state, 'cb.removeItem("Messingschlüssel"); cb.stopTimer("Countdown")');
    expect(afterRemove.ok).toBe(true);
    expect(afterRemove.state.inventoryItemIds).toEqual([]);
    expect(afterRemove.state.timerStates.timer_1.running).toBe(false);
  });

  it('blocks unsafe globals in the sandbox and stops infinite loops', () => {
    const game = makeTestGame();
    const state = startGame(game);

    const sandboxCheck = testRunLua(
      game,
      state,
      `
      return io == nil and os == nil and package == nil and debug == nil and dofile == nil and loadfile == nil and load == nil and require == nil
      `
    );
    expect(sandboxCheck.ok).toBe(true);
    expect(sandboxCheck.returnValue).toBe(true);

    const loopRes = testRunLua(game, state, 'while true do end');
    expect(loopRes.ok).toBe(false);
    expect(loopRes.error).toContain('Ausführungslimit');
    expect(loopRes.state.eventLog.some((e) => e.text.includes('Lua-Fehler'))).toBe(true);
  });

  it('works end-to-end inside runtime rules, flow analysis, and reviewer docs', () => {
    const game = makeTestGame();
    game.rules = [
      {
        id: 'r_qr',
        name: 'QR gibt Punkte',
        enabled: true,
        once: true,
        trigger: { type: 'onQrScan', qrCodeId: 'qr_1' },
        conditionMode: 'all',
        conditions: [],
        actions: [{ type: 'runLua', label: 'Bonus', code: 'cb.incVar("punkte", 10)' }],
      },
      {
        id: 'r_ans',
        name: 'Antwort beendet Spiel',
        enabled: true,
        once: true,
        trigger: { type: 'onInputAnswer', inputId: 'inp_1', matchMode: 'any' },
        conditionMode: 'all',
        conditions: [{ type: 'luaCondition', code: 'isEnoughPoints()' }],
        actions: [
          {
            type: 'runLua',
            label: 'Finale',
            code: 'cb.finishGame("Gewonnen", "Antwort: " .. (cb.getLastAnswer("Passwort") or ""))',
          },
        ],
      },
    ];

    let state = startGame(game);
    state = scanQrCode(game, state, 'CB-TEST').state;
    expect(state.variables.var_score).toBe(10);

    state = submitInputAnswer(game, state, 'inp_1', 'Sesam').state;
    expect(state.status).toBe('finished');
    expect(state.finishInfo?.message).toBe('Antwort: Sesam');

    const flow = analyzeGameFlow(game);
    expect(flow.issues.some((i) => i.messageKey === 'flow.issue.noFinish')).toBe(false);
    expect(flow.edges.some((e) => e.from === 'rule:r_ans' && e.to === 'sys:finish')).toBe(true);

    // Syntax error detection in flow analysis
    const brokenGame: GameDefinition = { ...game, luaScript: 'function broken(' };
    const brokenFlow = analyzeGameFlow(brokenGame);
    expect(brokenFlow.issues.some((i) => i.messageKey === 'flow.issue.luaSyntaxError')).toBe(true);

    // Reviewer doc includes Lua section
    const doc = buildReviewerPlainText(game, 'de');
    expect(doc).toContain('LUA-SKRIPTE');
    expect(doc).toContain('bonusPoints');
    expect(doc).toContain('cb.finishGame');
  });
});
