import { describe, expect, it } from 'vitest';
import { analyzeGameFlow } from '../flowAnalysis';
import { localizeGame } from '../localizeGame';
import {
  addPlayerNote,
  advanceDialog,
  deletePlayerNote,
  evaluateCondition,
  isTimeWindowActive,
  startGame,
  updatePosition,
} from '../runtime';
import { createDemoGame } from '../sampleGame';
import { createEmptyGame } from '../schema';
import { GAME_TEMPLATES } from '../templates';

describe('advanced features (sensors, story depth, owner comfort)', () => {
  it('evaluates timeWindow conditions including overnight spans, weekdays and negation', () => {
    const night = { type: 'timeWindow' as const, startTime: '20:00', endTime: '06:00' };
    expect(isTimeWindowActive(night, new Date(2026, 0, 10, 22, 30))).toBe(true);
    expect(isTimeWindowActive(night, new Date(2026, 0, 10, 3, 15))).toBe(true);
    expect(isTimeWindowActive(night, new Date(2026, 0, 10, 12, 0))).toBe(false);

    const day = {
      type: 'timeWindow' as const,
      startTime: '09:00',
      endTime: '17:00',
      daysOfWeek: [1, 2, 3], // Mon-Wed
    };
    // 2026-01-05 is Monday (1), 2026-01-10 is Saturday (6)
    expect(isTimeWindowActive(day, new Date(2026, 0, 5, 10, 0))).toBe(true);
    expect(isTimeWindowActive(day, new Date(2026, 0, 10, 10, 0))).toBe(false);

    const negated = { ...night, negated: true };
    expect(isTimeWindowActive(negated, new Date(2026, 0, 10, 22, 30))).toBe(false);
    expect(isTimeWindowActive(negated, new Date(2026, 0, 10, 12, 0))).toBe(true);
  });

  it('supports rule addNote (deduped) and player notes add/delete', () => {
    const game = createEmptyGame('Notes-Test');
    game.rules = [
      {
        id: 'r1',
        name: 'Notiz speichern',
        enabled: true,
        trigger: { type: 'onGameStart' },
        conditionMode: 'all',
        conditions: [],
        actions: [
          { type: 'addNote', title: 'Code', text: '427' },
          { type: 'addNote', title: 'Code', text: '427' },
        ],
      },
    ];
    let state = startGame(game);
    expect(state.notes).toHaveLength(1);
    expect(state.notes[0].title).toBe('Code');
    expect(state.notes[0].source).toBe('rule');

    state = addPlayerNote(state, 'Eigene Notiz', 'Unter der Wurzel');
    expect(state.notes).toHaveLength(2);
    const playerNoteId = state.notes[1].id;
    state = deletePlayerNote(state, playerNoteId);
    expect(state.notes).toHaveLength(1);
  });

  it('runs branching dialogs, sets choice variables, and fires onDialogEnd', () => {
    const game = createEmptyGame('Dialog-Test');
    game.variables = [{ id: 'v_brave', name: 'brave', type: 'boolean', initialValue: false }];
    game.dialogs = [
      {
        id: 'd1',
        name: 'Test-Dialog',
        startNodeId: 'n1',
        nodes: [
          {
            id: 'n1',
            speaker: 'Wächter',
            text: 'Welcher Weg?',
            choices: [
              {
                id: 'c1',
                label: 'Mutig',
                nextNodeId: 'n2',
                setVariableId: 'v_brave',
                setVariableValue: true,
              },
            ],
          },
          {
            id: 'n2',
            speaker: 'Wächter',
            text: 'Dann geh weiter!',
            choices: [{ id: 'c2', label: 'Ende' }],
          },
        ],
      },
    ];
    game.rules = [
      {
        id: 'r_start',
        name: 'Start',
        enabled: true,
        trigger: { type: 'onGameStart' },
        conditionMode: 'all',
        conditions: [],
        actions: [{ type: 'startDialog', dialogId: 'd1' }],
      },
      {
        id: 'r_end',
        name: 'Ende',
        enabled: true,
        trigger: { type: 'onDialogEnd', dialogId: 'd1', lastNodeId: 'n2' },
        conditionMode: 'all',
        conditions: [{ type: 'variableCompare', variableId: 'v_brave', operator: '==', value: true }],
        actions: [{ type: 'showMessage', title: 'Geschafft', text: 'Dialog fertig!' }],
      },
    ];

    let state = startGame(game);
    expect(state.activeDialog).toEqual({ dialogId: 'd1', currentNodeId: 'n1' });

    const step1 = advanceDialog(game, state, 'c1');
    state = step1.state;
    expect(state.variables['v_brave']).toBe(true);
    expect(state.activeDialog).toEqual({ dialogId: 'd1', currentNodeId: 'n2' });

    const step2 = advanceDialog(game, state, 'c2');
    state = step2.state;
    expect(state.activeDialog).toBeNull();
    expect(step2.rulesTriggered).toBe(1);
    expect(state.messageQueue[0].title).toBe('Geschafft');
  });

  it('activates random unvisited zone and checks allZonesVisited', () => {
    const game = createEmptyGame('Random-Zones');
    game.zones = [
      {
        id: 'z1',
        name: 'Z1',
        description: '',
        shape: { type: 'circle', center: { lat: 51.0, lng: 9.0 }, radiusMeters: 30 },
        active: false,
        visible: false,
        showOnMap: true,
      },
      {
        id: 'z2',
        name: 'Z2',
        description: '',
        shape: { type: 'circle', center: { lat: 51.002, lng: 9.0 }, radiusMeters: 30 },
        active: false,
        visible: false,
        showOnMap: true,
      },
    ];
    game.rules = [
      {
        id: 'r1',
        name: 'Random',
        enabled: true,
        trigger: { type: 'onGameStart' },
        conditionMode: 'all',
        conditions: [],
        actions: [
          {
            type: 'activateRandomZone',
            zoneIds: ['z1', 'z2'],
            mode: 'nextUnvisited',
            deactivateOthers: true,
          },
        ],
      },
    ];

    let state = startGame(game);
    const activeCount = Object.values(state.zoneStates).filter((z) => z.active).length;
    expect(activeCount).toBe(1);

    state = updatePosition(game, state, { lat: 51.0, lng: 9.0 });
    expect(
      evaluateCondition(state, { type: 'allZonesVisited', zoneIds: ['z1', 'z2'] })
    ).toBe(false);
  });

  it('localizes demo game into English and falls back cleanly for German', () => {
    const demo = createDemoGame();
    const deGame = localizeGame(demo, 'de');
    expect(deGame.meta.title).toBe('Das Geheimnis der alten Eiche');

    const enGame = localizeGame(demo, 'en');
    expect(enGame.meta.title).toBe('The Secret of the Old Oak');
    expect(enGame.zones[0].name).toBe('Old Signpost');
    expect(enGame.characters[0].name).toBe('Old Forester');
    expect(enGame.minigames.find((m) => m.id === 'mg_compass')?.name).toBe(
      'Compass Bearing to the Oak'
    );
    expect(enGame.rules.find((r) => r.id === 'rule_start')?.actions[0]).toMatchObject({
      type: 'showMessage',
      title: 'Welcome to the trail!',
    });
  });

  it('analyzes game flow and detects broken refs and unreachable hidden zones', () => {
    const demo = createDemoGame();
    const demoFlow = analyzeGameFlow(demo);
    expect(demoFlow.issues.filter((i) => i.severity === 'error')).toHaveLength(0);

    const broken = createEmptyGame('Broken');
    broken.zones = [
      {
        id: 'z_hidden',
        name: 'Versteckt',
        description: '',
        shape: { type: 'circle', center: { lat: 51.0, lng: 9.0 }, radiusMeters: 20 },
        active: false,
        visible: false,
        showOnMap: true,
      },
    ];
    broken.rules = [
      {
        id: 'r_bad',
        name: 'Kaputte Regel',
        enabled: true,
        trigger: { type: 'onZoneEnter', zoneId: 'nonexistent' },
        conditionMode: 'all',
        conditions: [],
        actions: [],
      },
    ];
    const brokenFlow = analyzeGameFlow(broken);
    expect(brokenFlow.issues.some((i) => i.severity === 'error')).toBe(true);
    expect(brokenFlow.issues.some((i) => i.messageKey === 'flow.issue.unreachableZone')).toBe(true);
    expect(brokenFlow.issues.some((i) => i.messageKey === 'flow.issue.noFinish')).toBe(true);
  });

  it('creates valid playable games from all 3 templates', () => {
    expect(GAME_TEMPLATES).toHaveLength(3);
    for (const tpl of GAME_TEMPLATES) {
      const game = tpl.create();
      expect(game.meta.title.length).toBeGreaterThan(0);
      expect(game.zones.length).toBeGreaterThan(0);
      const hasFinish = game.rules.some((r) => r.actions.some((a) => a.type === 'finishGame'));
      expect(hasFinish).toBe(true);
      const flow = analyzeGameFlow(game);
      expect(flow.issues.filter((i) => i.severity === 'error')).toHaveLength(0);
    }
  });
});
