import {
  SCHEMA_VERSION,
  generateId,
  generateQrCodeValue,
  slugifyTitle,
  type GameDefinition,
} from './schema';

export type GameTemplateId = 'qr-multi' | 'night-cache' | 'escape-walk';

export interface GameTemplateMeta {
  id: GameTemplateId;
  titleKey: string;
  descKey: string;
  badgeKey: string;
  create: () => GameDefinition;
}

function createQrMultiTemplate(): GameDefinition {
  const now = new Date().toISOString();
  const id = generateId('game');
  const title = 'QR-Multi Vorlage';
  const z1 = generateId('zone');
  const z2 = generateId('zone');
  const z3 = generateId('zone');
  const qr1 = generateId('qr');
  const qr2 = generateId('qr');
  const qr3 = generateId('qr');
  const t1 = generateId('task');
  const t2 = generateId('task');
  const t3 = generateId('task');
  const code1 = generateQrCodeValue('S1');
  const code2 = generateQrCodeValue('S2');
  const code3 = generateQrCodeValue('S3');

  return {
    id,
    slug: `${slugifyTitle(title)}-${id.slice(-4)}`,
    status: 'draft',
    schemaVersion: SCHEMA_VERSION,
    meta: {
      title,
      description: 'Drei aufeinanderfolgende Stationen mit QR-Plaketten, Notizbuch-Hinweisen und Final-Koordinaten.',
      author: 'Cache-Owner',
      difficulty: 2,
      terrain: 2,
      startLocation: { lat: 51.3127, lng: 9.4797 },
      playAnywhere: false,
      defaultFinalCoordinates: 'N 51° 18.800 E 009° 29.000',
      defaultFinishMessage: 'Stark! Du hast alle drei QR-Stationen gemeistert.',
      createdAt: now,
      updatedAt: now,
    },
    zones: [
      {
        id: z1,
        name: 'Station 1 – Start',
        description: 'Suche hier die erste QR-Plakette.',
        shape: { type: 'circle', center: { lat: 51.3129, lng: 9.4799 }, radiusMeters: 30 },
        active: true,
        visible: true,
        showOnMap: true,
        color: '#059669',
        vibrateOnEnter: true,
      },
      {
        id: z2,
        name: 'Station 2 – Wegpunkt',
        description: 'Hier wartet die zweite QR-Plakette.',
        shape: { type: 'circle', center: { lat: 51.3135, lng: 9.481 }, radiusMeters: 30 },
        active: false,
        visible: false,
        showOnMap: true,
        color: '#2563eb',
        vibrateOnEnter: true,
      },
      {
        id: z3,
        name: 'Station 3 – Finale',
        description: 'Die letzte QR-Plakette enthüllt das Final.',
        shape: { type: 'circle', center: { lat: 51.3128, lng: 9.4822 }, radiusMeters: 30 },
        active: false,
        visible: false,
        showOnMap: true,
        color: '#d97706',
        vibrateOnEnter: true,
      },
    ],
    items: [],
    characters: [],
    tasks: [
      { id: t1, title: 'Station 1 scannen', description: `Scanne den QR-Code ${code1}.`, status: 'active', targetZoneId: z1 },
      { id: t2, title: 'Station 2 scannen', description: `Scanne den QR-Code ${code2}.`, status: 'inactive', targetZoneId: z2 },
      { id: t3, title: 'Station 3 scannen', description: `Scanne den QR-Code ${code3}.`, status: 'inactive', targetZoneId: z3 },
    ],
    inputs: [],
    dialogs: [],
    minigames: [],
    qrCodes: [
      { id: qr1, label: 'Plakette Station 1', code: code1, description: 'Rückseite des ersten Schildes.' },
      { id: qr2, label: 'Plakette Station 2', code: code2, description: 'Am Wegkreuz befestigt.' },
      { id: qr3, label: 'Plakette Station 3', code: code3, description: 'Letzte Station vor dem Logbuch.' },
    ],
    timers: [],
    variables: [],
    media: [],
    rules: [
      {
        id: generateId('rule'),
        name: 'Start-Begrüßung',
        enabled: true,
        once: true,
        trigger: { type: 'onGameStart' },
        conditionMode: 'all',
        conditions: [],
        actions: [
          { type: 'showMessage', title: 'Willkommen zum QR-Multi!', text: 'Begib dich zu Station 1 und scanne die erste Plakette.' },
        ],
      },
      {
        id: generateId('rule'),
        name: 'QR 1 → Station 2',
        enabled: true,
        once: true,
        trigger: { type: 'onQrScan', qrCodeId: qr1 },
        conditionMode: 'all',
        conditions: [],
        actions: [
          { type: 'addNote', title: 'Hinweis Station 1', text: 'Merke dir die Zahl: 7' },
          { type: 'setTaskStatus', taskId: t1, status: 'completed' },
          { type: 'setTaskStatus', taskId: t2, status: 'active' },
          { type: 'setZoneState', zoneId: z2, active: true, visible: true },
          { type: 'showMessage', title: 'Station 1 gelöst!', text: 'Hinweis wurde ins Notizbuch gelegt. Auf zu Station 2!' },
        ],
      },
      {
        id: generateId('rule'),
        name: 'QR 2 → Station 3',
        enabled: true,
        once: true,
        trigger: { type: 'onQrScan', qrCodeId: qr2 },
        conditionMode: 'all',
        conditions: [],
        actions: [
          { type: 'addNote', title: 'Hinweis Station 2', text: 'Merke dir die Zahl: 3' },
          { type: 'setTaskStatus', taskId: t2, status: 'completed' },
          { type: 'setTaskStatus', taskId: t3, status: 'active' },
          { type: 'setZoneState', zoneId: z3, active: true, visible: true },
          { type: 'showMessage', title: 'Station 2 gelöst!', text: 'Weiter zur letzten Station!' },
        ],
      },
      {
        id: generateId('rule'),
        name: 'QR 3 → Finale',
        enabled: true,
        once: true,
        trigger: { type: 'onQrScan', qrCodeId: qr3 },
        conditionMode: 'all',
        conditions: [],
        actions: [
          { type: 'setTaskStatus', taskId: t3, status: 'completed' },
          {
            type: 'finishGame',
            title: 'QR-Multi geschafft!',
            message: 'Alle Plaketten gefunden. Hier sind die Final-Koordinaten!',
            finalCoordinates: 'N 51° 18.800 E 009° 29.000',
          },
        ],
      },
    ],
  };
}

function createNightCacheTemplate(): GameDefinition {
  const now = new Date().toISOString();
  const id = generateId('game');
  const title = 'Nachtcache Vorlage';
  const zStart = generateId('zone');
  const mgCompass = generateId('mg');
  const mgUv = generateId('mg');
  const task1 = generateId('task');

  return {
    id,
    slug: `${slugifyTitle(title)}-${id.slice(-4)}`,
    status: 'draft',
    schemaVersion: SCHEMA_VERSION,
    meta: {
      title,
      description: 'Atmosphärischer Nachtcache mit Tageszeit-Bedingung (20:00–06:00), Kompass-Peilung, UV-Lampe und Zonen-Vibration.',
      author: 'Cache-Owner',
      difficulty: 3,
      terrain: 2.5,
      startLocation: { lat: 51.3127, lng: 9.4797 },
      playAnywhere: false,
      defaultFinalCoordinates: 'N 51° 18.910 E 009° 29.320',
      defaultFinishMessage: 'Die Nacht hat ihr Geheimnis gelüftet!',
      createdAt: now,
      updatedAt: now,
    },
    zones: [
      {
        id: zStart,
        name: 'Nacht-Einstieg',
        description: 'Bei Dunkelheit offenbart der Kompass hier die geheime Richtung.',
        shape: { type: 'circle', center: { lat: 51.3129, lng: 9.4801 }, radiusMeters: 35 },
        active: true,
        visible: true,
        showOnMap: true,
        color: '#4f46e5',
        vibrateOnEnter: true,
      },
    ],
    items: [],
    characters: [],
    tasks: [
      {
        id: task1,
        title: 'Peile im Schutz der Dunkelheit',
        description: 'Betritt die Startzone (zwischen 20:00 und 06:00 Uhr erscheint ein Nacht-Bonus!).',
        status: 'active',
        targetZoneId: zStart,
      },
    ],
    inputs: [],
    dialogs: [],
    minigames: [
      {
        id: mgCompass,
        name: 'Kompass-Peilung',
        prompt: 'Drehe dich genau nach Südosten (135°), bis das Signal einrastet.',
        config: {
          type: 'compass',
          targetBearingDeg: 135,
          toleranceDeg: 18,
          holdSeconds: 2,
          hint: 'Zwischen Osten (90°) und Süden (180°).',
        },
      },
      {
        id: mgUv,
        name: 'UV-Nachtschrift',
        prompt: 'Leuchte mit der UV-Lampe über die Fläche und gib den Code ein.',
        config: {
          type: 'uvLight',
          secretText: 'NACHT: 909',
          secretXPercent: 58,
          secretYPercent: 48,
          spotlightRadiusPx: 66,
          verifyCode: '909',
        },
      },
    ],
    qrCodes: [],
    timers: [],
    variables: [],
    media: [],
    rules: [
      {
        id: generateId('rule'),
        name: 'Nacht-Bonus (20:00–06:00)',
        enabled: true,
        once: true,
        trigger: { type: 'onGameStart' },
        conditionMode: 'all',
        conditions: [{ type: 'timeWindow', startTime: '20:00', endTime: '06:00' }],
        actions: [
          {
            type: 'addNote',
            title: 'Nacht-Hinweis',
            text: 'Du spielst bei Nacht! Peile später nach 135° (Südosten).',
          },
          {
            type: 'showMessage',
            title: 'Die Dunkelheit bricht herein…',
            text: 'Perfekte Zeit für diesen Nachtcache! Ein geheimer Hinweis wurde in deinem Notizbuch gespeichert.',
          },
        ],
      },
      {
        id: generateId('rule'),
        name: 'Zone betreten → Kompass',
        enabled: true,
        once: true,
        trigger: { type: 'onZoneEnter', zoneId: zStart },
        conditionMode: 'all',
        conditions: [],
        actions: [{ type: 'openMinigame', minigameId: mgCompass }],
      },
      {
        id: generateId('rule'),
        name: 'Kompass gelöst → UV-Licht',
        enabled: true,
        once: true,
        trigger: { type: 'onMinigameResult', minigameId: mgCompass, outcome: 'solved' },
        conditionMode: 'all',
        conditions: [],
        actions: [{ type: 'openMinigame', minigameId: mgUv }],
      },
      {
        id: generateId('rule'),
        name: 'UV-Licht gelöst → Finale',
        enabled: true,
        once: true,
        trigger: { type: 'onMinigameResult', minigameId: mgUv, outcome: 'solved' },
        conditionMode: 'all',
        conditions: [],
        actions: [
          { type: 'setTaskStatus', taskId: task1, status: 'completed' },
          {
            type: 'finishGame',
            title: 'Nachtcache gelöst!',
            message: 'Hervorragende Orientierung in der Dunkelheit!',
            finalCoordinates: 'N 51° 18.910 E 009° 29.320',
          },
        ],
      },
    ],
  };
}

function createEscapeWalkTemplate(): GameDefinition {
  const now = new Date().toISOString();
  const id = generateId('game');
  const title = 'Escape-Walk mit Timer';
  const z1 = generateId('zone');
  const tm1 = generateId('timer');
  const dlg = generateId('dlg');
  const n1 = generateId('node');
  const n2 = generateId('node');
  const mgShake = generateId('mg');
  const mgLock = generateId('mg');
  const ch = generateId('char');
  const cmdTalk = generateId('cmd');
  const t1 = generateId('task');

  return {
    id,
    slug: `${slugifyTitle(title)}-${id.slice(-4)}`,
    status: 'draft',
    schemaVersion: SCHEMA_VERSION,
    meta: {
      title,
      description: 'Spannender 15-Minuten-Escape-Walk mit verzweigendem Dialog, Schüttel-Geste, Notizbuch und Zahlenschloss.',
      author: 'Cache-Owner',
      difficulty: 3,
      terrain: 1.5,
      startLocation: { lat: 51.3127, lng: 9.4797 },
      playAnywhere: true,
      defaultFinalCoordinates: 'N 51° 18.777 E 009° 29.111',
      defaultFinishMessage: 'Rechtzeitig entkommen!',
      createdAt: now,
      updatedAt: now,
    },
    zones: [
      {
        id: z1,
        name: 'Tresor-Platz',
        description: 'Ein geheimnisvoller Wächter bewacht hier den Escape-Tresor.',
        shape: { type: 'circle', center: { lat: 51.3127, lng: 9.4797 }, radiusMeters: 40 },
        active: true,
        visible: true,
        showOnMap: true,
        color: '#dc2626',
        vibrateOnEnter: true,
      },
    ],
    items: [],
    characters: [
      {
        id: ch,
        name: 'Wächter des Tresors',
        description: 'Er kennt den Ablauf, doch die Zeit läuft.',
        zoneId: z1,
        visible: true,
        commands: [{ id: cmdTalk, label: 'Befragen', enabled: true }],
      },
    ],
    tasks: [
      {
        id: t1,
        title: 'Knacke den Tresor in 15 Minuten',
        description: 'Befrage den Wächter, mische den Trank und öffne das Zahlenschloss.',
        status: 'active',
        targetZoneId: z1,
      },
    ],
    inputs: [],
    dialogs: [
      {
        id: dlg,
        name: 'Gespräch mit dem Wächter',
        startNodeId: n1,
        nodes: [
          {
            id: n1,
            speaker: 'Wächter',
            text: 'Die Zeit tickt! Willst du den kurzen Tipp oder direkt zur Aufgabe?',
            choices: [
              { id: generateId('ch'), label: 'Gib mir den Tipp!', nextNodeId: n2 },
              { id: generateId('ch'), label: 'Direkt starten!' },
            ],
          },
          {
            id: n2,
            speaker: 'Wächter',
            text: 'Der Code des Tresors lautet 519. Erst aber schüttele das Siegel kräftig!',
            choices: [{ id: generateId('ch'), label: 'Verstanden, los geht’s!' }],
          },
        ],
      },
    ],
    minigames: [
      {
        id: mgShake,
        name: 'Siegel schütteln',
        prompt: 'Schüttle dein Smartphone 5 Mal, um das alte Siegel zu brechen!',
        config: {
          type: 'shake',
          targetShakes: 5,
          sensitivity: 14,
          hint: 'Oder tippe alternativ mehrfach auf den Button.',
        },
      },
      {
        id: mgLock,
        name: 'Tresor-Schloss',
        prompt: 'Stelle den dreistelligen Code ein.',
        config: {
          type: 'lock',
          wheelMode: 'digits',
          solution: '519',
          hint: 'Der Wächter hat dir den Code verraten (519).',
        },
      },
    ],
    qrCodes: [],
    timers: [
      {
        id: tm1,
        name: 'Escape-Countdown',
        durationSeconds: 900,
        mode: 'countdown',
        autoStart: true,
      },
    ],
    variables: [],
    media: [],
    rules: [
      {
        id: generateId('rule'),
        name: 'Start-Nachricht',
        enabled: true,
        once: true,
        trigger: { type: 'onGameStart' },
        conditionMode: 'all',
        conditions: [],
        actions: [
          {
            type: 'showMessage',
            title: 'Der Countdown läuft!',
            text: 'Du hast 15 Minuten! Begib dich zum Tresor-Platz und sprich mit dem Wächter.',
          },
        ],
      },
      {
        id: generateId('rule'),
        name: 'Wächter befragen',
        enabled: true,
        once: false,
        trigger: { type: 'onCommand', entityId: ch, commandId: cmdTalk },
        conditionMode: 'all',
        conditions: [],
        actions: [{ type: 'startDialog', dialogId: dlg }],
      },
      {
        id: generateId('rule'),
        name: 'Nach Dialog → Schütteln',
        enabled: true,
        once: true,
        trigger: { type: 'onDialogEnd', dialogId: dlg },
        conditionMode: 'all',
        conditions: [],
        actions: [
          { type: 'addNote', title: 'Tresor-Code', text: 'Code vom Wächter: 519' },
          { type: 'openMinigame', minigameId: mgShake },
        ],
      },
      {
        id: generateId('rule'),
        name: 'Schütteln → Schloss',
        enabled: true,
        once: true,
        trigger: { type: 'onMinigameResult', minigameId: mgShake, outcome: 'solved' },
        conditionMode: 'all',
        conditions: [],
        actions: [{ type: 'openMinigame', minigameId: mgLock }],
      },
      {
        id: generateId('rule'),
        name: 'Schloss → Finale',
        enabled: true,
        once: true,
        trigger: { type: 'onMinigameResult', minigameId: mgLock, outcome: 'solved' },
        conditionMode: 'all',
        conditions: [],
        actions: [
          { type: 'controlTimer', timerId: tm1, command: 'stop' },
          { type: 'setTaskStatus', taskId: t1, status: 'completed' },
          {
            type: 'finishGame',
            title: 'Ausbruch gelungen!',
            message: 'Der Tresor öffnet sich rechtzeitig!',
            finalCoordinates: 'N 51° 18.777 E 009° 29.111',
          },
        ],
      },
      {
        id: generateId('rule'),
        name: 'Countdown abgelaufen',
        enabled: true,
        once: true,
        trigger: { type: 'onTimerExpire', timerId: tm1 },
        conditionMode: 'all',
        conditions: [],
        actions: [
          {
            type: 'showMessage',
            title: 'Zeit abgelaufen!',
            text: 'Die 15 Minuten sind um – du darfst das Rätsel aber trotzdem zu Ende spielen!',
          },
        ],
      },
    ],
  };
}

export const GAME_TEMPLATES: GameTemplateMeta[] = [
  {
    id: 'qr-multi',
    titleKey: 'templates.qrMulti.title',
    descKey: 'templates.qrMulti.desc',
    badgeKey: 'templates.qrMulti.badge',
    create: createQrMultiTemplate,
  },
  {
    id: 'night-cache',
    titleKey: 'templates.nightCache.title',
    descKey: 'templates.nightCache.desc',
    badgeKey: 'templates.nightCache.badge',
    create: createNightCacheTemplate,
  },
  {
    id: 'escape-walk',
    titleKey: 'templates.escapeWalk.title',
    descKey: 'templates.escapeWalk.desc',
    badgeKey: 'templates.escapeWalk.badge',
    create: createEscapeWalkTemplate,
  },
];
