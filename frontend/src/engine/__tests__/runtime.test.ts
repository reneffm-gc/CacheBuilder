import { describe, expect, it } from 'vitest';
import {
  completeMinigame,
  consumeAudioQueue,
  dismissCurrentMessage,
  dismissCurrentMinigame,
  evaluateCondition,
  executeCommand,
  getInventoryItems,
  getVisibleCharactersInZone,
  getVisibleItemsInZone,
  scanQrCode,
  startGame,
  submitInputAnswer,
  tickTimers,
  updatePosition,
} from '../runtime';
import { createDemoGame } from '../sampleGame';
import { createEmptyGame } from '../schema';

describe('game runtime (Stufe 2)', () => {
  it('plays through the full demo game including all 5 minigames, character, items, combine, QR, timer and input', () => {
    const game = createDemoGame();
    let state = startGame(game);

    // Startregel feuert Begrüßung mit Bild
    expect(state.status).toBe('playing');
    expect(state.messageQueue).toHaveLength(1);
    expect(state.messageQueue[0].mediaId).toBe('media_eiche');
    state = dismissCurrentMessage(state);

    // Zone 1 betreten
    state = updatePosition(game, state, { lat: 51.3131, lng: 9.4806 });
    expect(state.insideZoneIds).toContain('zone_wegweiser');
    expect(state.taskStates['task_wegweiser']).toBe('completed');
    expect(state.taskStates['task_qr']).toBe('active');
    state = dismissCurrentMessage(state);

    // Förster und Schlüssel sind in Zone 1 sichtbar
    expect(getVisibleCharactersInZone(game, state, 'zone_wegweiser').map((c) => c.id)).toEqual([
      'char_foerster',
    ]);
    expect(getVisibleItemsInZone(game, state, 'zone_wegweiser').map((i) => i.id)).toEqual([
      'item_schluessel',
    ]);

    // Förster ansprechen
    const talkRes = executeCommand(game, state, 'char_foerster', 'cmd_sprechen');
    expect(talkRes.rulesTriggered).toBe(1);
    expect(talkRes.state.messageQueue[0].title).toContain('Förster');
    state = dismissCurrentMessage(talkRes.state);

    // Minispiel 1: Morse-Funkspruch öffnen & lösen -> Pergamentkarte im Inventar
    const morseOpen = executeCommand(game, state, 'char_foerster', 'cmd_morse');
    expect(morseOpen.state.pendingMinigameQueue).toEqual(['mg_morse']);
    const morseSolved = completeMinigame(game, morseOpen.state, 'mg_morse', 'solved');
    expect(morseSolved.state.pendingMinigameQueue).toEqual([]);
    expect(morseSolved.state.solvedMinigameIds).toContain('mg_morse');
    expect(getInventoryItems(game, morseSolved.state).map((i) => i.id)).toContain('item_pergament');
    state = dismissCurrentMessage(morseSolved.state);

    // Minispiel 2: UV-Geheimschrift öffnen & lösen
    const uvOpen = executeCommand(game, state, 'item_pergament', 'cmd_uv');
    expect(uvOpen.state.pendingMinigameQueue).toEqual(['mg_uv']);
    const uvSolved = completeMinigame(game, uvOpen.state, 'mg_uv', 'solved');
    expect(uvSolved.state.solvedMinigameIds).toContain('mg_uv');
    state = dismissCurrentMessage(uvSolved.state);

    // Schlüssel aufnehmen -> wandert ins Inventar
    const takeRes = executeCommand(game, state, 'item_schluessel', 'cmd_nehmen');
    expect(takeRes.rulesTriggered).toBe(1);
    state = dismissCurrentMessage(takeRes.state);
    expect(getInventoryItems(game, state).map((i) => i.id)).toContain('item_schluessel');
    expect(getVisibleItemsInZone(game, state, 'zone_wegweiser')).toEqual([]);

    // QR-Code scannen -> Lichtung aktiv, Signal-Detektor im Inventar & Timer startet
    const wrongScan = scanQrCode(game, state, 'FALSCH-00');
    expect(wrongScan.matchedQr).toBeNull();
    const okScan = scanQrCode(game, wrongScan.state, '  eiche-42 ');
    expect(okScan.matchedQr?.id).toBe('qr_wegweiser');
    state = dismissCurrentMessage(okScan.state);
    expect(state.zoneStates['zone_lichtung']).toEqual({ active: true, visible: true });
    expect(getInventoryItems(game, state).map((i) => i.id)).toContain('item_detektor');
    expect(state.timerStates['timer_nebel'].running).toBe(true);

    // Minispiel 3: Signal-Detektor (Heiß-Kalt) öffnen & lösen
    const hcOpen = executeCommand(game, state, 'item_detektor', 'cmd_scan');
    expect(hcOpen.state.pendingMinigameQueue).toEqual(['mg_hotcold']);
    const hcSolved = completeMinigame(game, hcOpen.state, 'mg_hotcold', 'solved');
    expect(hcSolved.state.solvedMinigameIds).toContain('mg_hotcold');
    state = dismissCurrentMessage(hcSolved.state);

    // Timer um 30 s weiterzählen
    state = tickTimers(game, state, 30);
    expect(state.timerStates['timer_nebel'].remainingSeconds).toBe(270);

    // Zone 2 betreten: Stamm ist sichtbar, Truhe noch versteckt
    state = updatePosition(game, state, { lat: 51.312, lng: 9.4828 });
    expect(getVisibleItemsInZone(game, state, 'zone_lichtung').map((i) => i.id)).toEqual([
      'item_stamm',
    ]);

    // Minispiel 4: Bild-Hotspot am Eichenstamm -> Truhe wird sichtbar
    const hsOpen = executeCommand(game, state, 'item_stamm', 'cmd_absuchen');
    expect(hsOpen.state.pendingMinigameQueue).toEqual(['mg_hotspot']);
    const hsSolved = completeMinigame(game, hsOpen.state, 'mg_hotspot', 'solved');
    state = dismissCurrentMessage(hsSolved.state);
    expect(getVisibleItemsInZone(game, state, 'zone_lichtung').map((i) => i.id)).toEqual([
      'item_stamm',
      'item_truhe',
    ]);

    // Schlüssel mit Truhe benutzen -> öffnet Zahlenschloss (Minispiel 5)
    const combineRes = executeCommand(
      game,
      state,
      'item_schluessel',
      'cmd_benutzen_mit',
      'item_truhe'
    );
    expect(combineRes.rulesTriggered).toBe(1);
    expect(combineRes.state.pendingMinigameQueue).toEqual(['mg_lock']);

    // Zahlenschloss lösen -> öffnet klassisches Eichen-Rätsel
    const lockSolved = completeMinigame(game, combineRes.state, 'mg_lock', 'solved');
    state = lockSolved.state;
    expect(state.solvedMinigameIds).toContain('mg_lock');
    expect(state.pendingInputQueue).toEqual(['input_raetsel']);

    // Falsche Antwort
    const wrongAns = submitInputAnswer(game, state, 'input_raetsel', '21');
    expect(wrongAns.state.status).toBe('playing');
    expect(wrongAns.state.messageQueue[0].title).toContain('klemmt');
    state = dismissCurrentMessage(wrongAns.state);

    // Richtige Antwort -> Spiel fertig & Timer gestoppt
    const rightAns = submitInputAnswer(game, state, 'input_raetsel', '42');
    state = rightAns.state;
    expect(state.status).toBe('finished');
    expect(state.timerStates['timer_nebel'].running).toBe(false);
    expect(state.taskStates['task_lichtung']).toBe('completed');
    expect(state.finishInfo?.finalCoordinates).toBe('N 51° 18.842 E 009° 29.415');
    expect(state.finishInfo?.completionCode).toMatch(/^CB-[A-Z0-9]{4}-[A-Z0-9]{2}$/);
    expect(state.visitedZoneIds).toContain('zone_wegweiser');
    expect(state.visitedZoneIds).toContain('zone_lichtung');
  });

  it('omits completionCode when meta.completionCodeEnabled is false', () => {
    const game = createEmptyGame('Ohne-Code-Spiel');
    game.meta.completionCodeEnabled = false;
    game.rules = [
      {
        id: 'r_finish',
        name: 'Beenden',
        enabled: true,
        trigger: { type: 'onGameStart' },
        conditionMode: 'all',
        conditions: [],
        actions: [{ type: 'finishGame', title: 'Fertig', message: 'Geschafft!' }],
      },
    ];

    const state = startGame(game);
    expect(state.status).toBe('finished');
    expect(state.finishInfo?.title).toBe('Fertig');
    expect(state.finishInfo?.completionCode).toBeUndefined();
  });

  it('supports minigameSolved condition (incl. negated), failed outcome and dismissCurrentMinigame', () => {
    const game = createEmptyGame('Minigame-Test');
    game.minigames = [
      {
        id: 'mg_1',
        name: 'Schloss',
        prompt: 'Code eingeben',
        config: { type: 'lock', wheelMode: 'digits', solution: '123' },
      },
    ];
    game.variables = [{ id: 'v_fails', name: 'fails', type: 'number', initialValue: 0 }];
    game.rules = [
      {
        id: 'r_open',
        name: 'Öffnen',
        enabled: true,
        trigger: { type: 'onGameStart' },
        conditionMode: 'all',
        conditions: [{ type: 'minigameSolved', minigameId: 'mg_1', negated: true }],
        actions: [{ type: 'openMinigame', minigameId: 'mg_1' }],
      },
      {
        id: 'r_fail',
        name: 'Fehlgeschlagen',
        enabled: true,
        trigger: { type: 'onMinigameResult', minigameId: 'mg_1', outcome: 'failed' },
        conditionMode: 'all',
        conditions: [],
        actions: [{ type: 'setVariable', variableId: 'v_fails', operation: 'increment', value: 1 }],
      },
    ];

    let state = startGame(game);
    expect(state.pendingMinigameQueue).toEqual(['mg_1']);
    expect(evaluateCondition(state, { type: 'minigameSolved', minigameId: 'mg_1' })).toBe(false);
    expect(
      evaluateCondition(state, { type: 'minigameSolved', minigameId: 'mg_1', negated: true })
    ).toBe(true);

    // Dismiss removes from queue without solving
    state = dismissCurrentMinigame(state);
    expect(state.pendingMinigameQueue).toEqual([]);
    expect(state.solvedMinigameIds).toEqual([]);

    // Failed outcome fires rule but does not mark solved
    const failRes = completeMinigame(game, state, 'mg_1', 'failed');
    state = failRes.state;
    expect(state.variables['v_fails']).toBe(1);
    expect(state.solvedMinigameIds).toEqual([]);

    // Solved marks solved
    const okRes = completeMinigame(game, state, 'mg_1', 'solved');
    state = okRes.state;
    expect(evaluateCondition(state, { type: 'minigameSolved', minigameId: 'mg_1' })).toBe(true);
    expect(
      evaluateCondition(state, { type: 'minigameSolved', minigameId: 'mg_1', negated: true })
    ).toBe(false);
  });

  it('handles countdown and interval timers', () => {
    const game = createEmptyGame('Timer-Test');
    game.timers = [
      { id: 't_cd', name: 'Countdown', durationSeconds: 10, mode: 'countdown', autoStart: true },
      { id: 't_iv', name: 'Intervall', durationSeconds: 5, mode: 'interval', autoStart: true },
    ];
    game.variables = [{ id: 'v_hits', name: 'hits', type: 'number', initialValue: 0 }];
    game.rules = [
      {
        id: 'r_cd',
        name: 'CD abgelaufen',
        enabled: true,
        trigger: { type: 'onTimerExpire', timerId: 't_cd' },
        conditionMode: 'all',
        conditions: [],
        actions: [{ type: 'setVariable', variableId: 'v_hits', operation: 'increment', value: 10 }],
      },
      {
        id: 'r_iv',
        name: 'Intervall Tick',
        enabled: true,
        trigger: { type: 'onTimerExpire', timerId: 't_iv' },
        conditionMode: 'all',
        conditions: [],
        actions: [{ type: 'setVariable', variableId: 'v_hits', operation: 'increment', value: 1 }],
      },
    ];

    let state = startGame(game);
    state = tickTimers(game, state, 5);
    expect(state.variables['v_hits']).toBe(1);
    expect(state.timerStates['t_iv'].running).toBe(true);
    expect(state.timerStates['t_iv'].remainingSeconds).toBe(5);
    expect(state.timerStates['t_cd'].remainingSeconds).toBe(5);

    state = tickTimers(game, state, 5);
    expect(state.variables['v_hits']).toBe(12);
    expect(state.timerStates['t_cd'].running).toBe(false);
    expect(state.timerStates['t_cd'].remainingSeconds).toBe(0);
    expect(state.timerStates['t_iv'].running).toBe(true);
  });

  it('supports random variables, moveCharacter, audioQueue, negated conditions and text input', () => {
    const game = createEmptyGame('Features-Test');
    game.zones = [
      {
        id: 'z1',
        name: 'A',
        description: '',
        shape: { type: 'circle', center: { lat: 51.0, lng: 9.0 }, radiusMeters: 30 },
        active: true,
        visible: true,
        showOnMap: true,
      },
    ];
    game.items = [
      {
        id: 'item_a',
        name: 'Kompass',
        description: '',
        location: { type: 'hidden' },
        visible: true,
        commands: [],
      },
    ];
    game.characters = [
      {
        id: 'char_a',
        name: 'Bote',
        description: '',
        visible: true,
        commands: [],
      },
    ];
    game.media = [
      { id: 'aud_1', kind: 'audio', label: 'Gong', url: 'data:audio/wav;base64,AA==' },
    ];
    game.variables = [
      { id: 'v_rand', name: 'rand', type: 'number', initialValue: 0 },
      { id: 'v_code', name: 'code', type: 'string', initialValue: '' },
    ];
    game.inputs = [
      {
        id: 'inp_code',
        name: 'Codewort',
        prompt: 'Gib das Codewort ein',
        inputType: 'text',
        choices: [],
        caseSensitive: false,
        targetVariableId: 'v_code',
      },
    ];
    game.rules = [
      {
        id: 'r_start',
        name: 'Start-Setup',
        enabled: true,
        trigger: { type: 'onGameStart' },
        conditionMode: 'all',
        conditions: [
          { type: 'hasItem', itemId: 'item_a', negated: true },
          { type: 'inZone', zoneId: 'z1', negated: true },
        ],
        actions: [
          { type: 'setVariable', variableId: 'v_rand', operation: 'random', value: 5, maxValue: 8 },
          { type: 'moveCharacter', characterId: 'char_a', zoneId: 'z1', visible: true },
          { type: 'playAudio', mediaId: 'aud_1' },
        ],
      },
      {
        id: 'r_input',
        name: 'Codewort prüfen',
        enabled: true,
        trigger: {
          type: 'onInputAnswer',
          inputId: 'inp_code',
          matchMode: 'equals',
          expectedAnswer: 'Geheim',
        },
        conditionMode: 'all',
        conditions: [{ type: 'characterInZone', characterId: 'char_a', zoneId: 'z1' }],
        actions: [{ type: 'giveItem', itemId: 'item_a' }],
      },
    ];

    let state = startGame(game);
    const randVal = Number(state.variables['v_rand']);
    expect(randVal).toBeGreaterThanOrEqual(5);
    expect(randVal).toBeLessThanOrEqual(8);
    expect(getVisibleCharactersInZone(game, state, 'z1').map((c) => c.id)).toEqual(['char_a']);
    expect(state.audioQueue).toHaveLength(1);
    state = consumeAudioQueue(state);
    expect(state.audioQueue).toHaveLength(0);

    const ans = submitInputAnswer(game, state, 'inp_code', '  geheim ');
    expect(ans.state.variables['v_code']).toBe('geheim');
    expect(ans.state.inventoryItemIds).toEqual(['item_a']);
  });
});
