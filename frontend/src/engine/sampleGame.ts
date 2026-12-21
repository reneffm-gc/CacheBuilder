import { SCHEMA_VERSION, type GameDefinition } from './schema';

const DEMO_OAK_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 220">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#d1fae5"/>
        <stop offset="100%" stop-color="#ecfdf5"/>
      </linearGradient>
    </defs>
    <rect width="400" height="220" fill="url(#sky)"/>
    <ellipse cx="200" cy="210" rx="220" ry="48" fill="#059669"/>
    <rect x="184" y="112" width="32" height="72" rx="6" fill="#78350f"/>
    <circle cx="200" cy="88" r="46" fill="#047857"/>
    <circle cx="160" cy="100" r="32" fill="#065f46"/>
    <circle cx="240" cy="100" r="32" fill="#10b981"/>
    <circle cx="200" cy="64" r="28" fill="#34d399"/>
    <circle cx="328" cy="48" r="22" fill="#fef3c7" stroke="#f59e0b" stroke-width="3"/>
    <text x="200" y="202" font-family="system-ui,sans-serif" font-size="14" font-weight="700" text-anchor="middle" fill="#ffffff">DIE ALTE EICHE</text>
  </svg>`
)}`;

export function createDemoGame(): GameDefinition {
  const now = new Date().toISOString();
  return {
    id: 'demo_alte_eiche',
    slug: 'geheimnis-der-alten-eiche',
    status: 'published',
    schemaVersion: SCHEMA_VERSION,
    meta: {
      title: 'Das Geheimnis der alten Eiche',
      description:
        'Komplettes Stufe-2-Demo-Spiel mit GPS-Zonen, Charakter (Förster), Gegenständen & Inventar („Benutzen mit“), QR-Code, Frage-Dialog, Timer, Bild und Final-Koordinaten!',
      author: 'CacheBuilder Team',
      difficulty: 2.5,
      terrain: 2,
      startLocation: { lat: 51.3127, lng: 9.4797 },
      playAnywhere: false,
      defaultFinalCoordinates: 'N 51° 18.842 E 009° 29.415',
      defaultFinishMessage: 'Du hast das Geheimnis der alten Eiche gelüftet!',
      createdAt: now,
      updatedAt: now,
    },
    media: [
      {
        id: 'media_eiche',
        kind: 'image',
        label: 'Die alte Eiche',
        url: DEMO_OAK_SVG,
        mimeType: 'image/svg+xml',
      },
    ],
    zones: [
      {
        id: 'zone_wegweiser',
        name: 'Alter Wegweiser',
        description:
          'Hier steht der verwitterte hölzerne Wegweiser. Ein alter Förster lehnt daran und eine QR-Plakette glänzt im Moos.',
        shape: {
          type: 'circle',
          center: { lat: 51.3131, lng: 9.4806 },
          radiusMeters: 35,
        },
        active: true,
        visible: true,
        showOnMap: true,
        color: '#059669',
      },
      {
        id: 'zone_lichtung',
        name: 'Lichtung der alten Eiche',
        description:
          'Die ruhige Lichtung hinter dem Hügel. In der Mitte wacht die alte Eiche über eine moosbewachsene Truhe.',
        shape: {
          type: 'polygon',
          points: [
            { lat: 51.3121, lng: 9.4820 },
            { lat: 51.3126, lng: 9.4832 },
            { lat: 51.3118, lng: 9.4835 },
            { lat: 51.3115, lng: 9.4824 },
          ],
        },
        active: false,
        visible: false,
        showOnMap: true,
        color: '#d97706',
      },
    ],
    characters: [
      {
        id: 'char_foerster',
        name: 'Alter Förster',
        description: 'Er kennt jeden Pfad rund um die alte Eiche und wirkt geheimnisvoll.',
        zoneId: 'zone_wegweiser',
        visible: true,
        mediaId: 'media_eiche',
        commands: [
          { id: 'cmd_sprechen', label: 'Ansprechen', enabled: true },
        ],
      },
    ],
    items: [
      {
        id: 'item_schluessel',
        name: 'Rostiger Schlüssel',
        description: 'Ein schwerer eiserner Schlüssel mit einer Eichel auf dem Griff.',
        location: { type: 'zone', zoneId: 'zone_wegweiser' },
        visible: true,
        commands: [
          { id: 'cmd_nehmen', label: 'Nehmen', enabled: true },
          {
            id: 'cmd_benutzen_mit',
            label: 'Benutzen mit …',
            requiresTargetItem: true,
            enabled: true,
          },
        ],
      },
      {
        id: 'item_truhe',
        name: 'Alte Holztruhe',
        description: 'Eine wetterfeste Truhe mit Zahlenschloss und rostigem Schlüsselloch.',
        location: { type: 'zone', zoneId: 'zone_lichtung' },
        visible: true,
        commands: [
          { id: 'cmd_untersuchen', label: 'Untersuchen', enabled: true },
        ],
      },
    ],
    tasks: [
      {
        id: 'task_wegweiser',
        title: 'Finde den alten Wegweiser',
        description: 'Begib dich in die grün markierte Zone auf der Karte.',
        status: 'active',
        targetZoneId: 'zone_wegweiser',
      },
      {
        id: 'task_qr',
        title: 'Nimm den Schlüssel & scanne die QR-Plakette',
        description:
          'Sprich mit dem Förster, nimm den Schlüssel im Tab „Hier“ auf und scanne den QR-Code (Testcode: EICHE-42).',
        status: 'inactive',
      },
      {
        id: 'task_lichtung',
        title: 'Öffne die Truhe auf der Lichtung',
        description:
          'Gehe zur Lichtung der alten Eiche und benutze den „Rostigen Schlüssel“ mit der „Alten Holztruhe“.',
        status: 'inactive',
        targetZoneId: 'zone_lichtung',
      },
    ],
    inputs: [
      {
        id: 'input_raetsel',
        name: 'Das Eichen-Rätsel',
        prompt: 'Die Truhe verlangt eine Zahl. Welche Zahl verbirgt sich auf der Wegweiser-Plakette?',
        inputType: 'choice',
        choices: ['21', '42', '84'],
        mediaId: 'media_eiche',
      },
    ],
    qrCodes: [
      {
        id: 'qr_wegweiser',
        label: 'Wegweiser-Plakette',
        code: 'EICHE-42',
        description: 'Kleine wetterfeste Plakette auf der Rückseite des Wegweisers.',
      },
    ],
    timers: [
      {
        id: 'timer_nebel',
        name: 'Abendnebel',
        durationSeconds: 300,
        mode: 'countdown',
        autoStart: false,
      },
    ],
    variables: [
      {
        id: 'var_code_gefunden',
        name: 'code_gefunden',
        type: 'boolean',
        initialValue: false,
      },
    ],
    rules: [
      {
        id: 'rule_start',
        name: 'Begrüßung beim Spielstart',
        enabled: true,
        once: true,
        trigger: { type: 'onGameStart' },
        conditionMode: 'all',
        conditions: [],
        actions: [
          {
            type: 'showMessage',
            title: 'Willkommen auf der Spur!',
            text: 'Ein alter Geocacher hat seine letzten Hinweise hinterlassen. Laufe zuerst zum „Alten Wegweiser“ (grüne Zone auf der Karte).',
            mediaId: 'media_eiche',
          },
        ],
      },
      {
        id: 'rule_enter_wegweiser',
        name: 'Wegweiser erreicht',
        enabled: true,
        once: true,
        trigger: { type: 'onZoneEnter', zoneId: 'zone_wegweiser' },
        conditionMode: 'all',
        conditions: [],
        actions: [
          {
            type: 'showMessage',
            title: 'Du hast den Wegweiser gefunden!',
            text: 'Schau im Tab „Hier“ vorbei: Dort warten der Alte Förster und ein rostiger Schlüssel. Scanne außerdem die QR-Plakette (Testcode: EICHE-42).',
          },
          { type: 'setTaskStatus', taskId: 'task_wegweiser', status: 'completed' },
          { type: 'setTaskStatus', taskId: 'task_qr', status: 'active' },
        ],
      },
      {
        id: 'rule_talk_foerster',
        name: 'Förster ansprechen',
        enabled: true,
        once: false,
        trigger: {
          type: 'onCommand',
          entityId: 'char_foerster',
          commandId: 'cmd_sprechen',
        },
        conditionMode: 'all',
        conditions: [],
        actions: [
          {
            type: 'showMessage',
            title: 'Der Alte Förster flüstert …',
            text: '„Nimm den rostigen Schlüssel mit! Ohne ihn öffnet sich die alte Holztruhe auf der Lichtung nicht. Und merk dir die Zahl auf der Plakette!“',
            mediaId: 'media_eiche',
          },
        ],
      },
      {
        id: 'rule_take_key',
        name: 'Schlüssel aufnehmen',
        enabled: true,
        once: true,
        trigger: {
          type: 'onCommand',
          entityId: 'item_schluessel',
          commandId: 'cmd_nehmen',
        },
        conditionMode: 'all',
        conditions: [],
        actions: [
          {
            type: 'moveItem',
            itemId: 'item_schluessel',
            location: { type: 'inventory' },
            visible: true,
          },
          {
            type: 'showMessage',
            title: 'Schlüssel eingesteckt',
            text: 'Der rostige Schlüssel liegt jetzt in deinem Inventar.',
          },
        ],
      },
      {
        id: 'rule_qr_wegweiser',
        name: 'QR-Code entschlüsselt',
        enabled: true,
        once: true,
        trigger: { type: 'onQrScan', qrCodeId: 'qr_wegweiser' },
        conditionMode: 'all',
        conditions: [],
        actions: [
          { type: 'setVariable', variableId: 'var_code_gefunden', operation: 'set', value: true },
          { type: 'setTaskStatus', taskId: 'task_qr', status: 'completed' },
          { type: 'setTaskStatus', taskId: 'task_lichtung', status: 'active' },
          { type: 'setZoneState', zoneId: 'zone_lichtung', active: true, visible: true },
          { type: 'controlTimer', timerId: 'timer_nebel', command: 'start' },
          {
            type: 'showMessage',
            title: 'Hinweis freigeschaltet!',
            text: 'Die Plakette verrät den geheimen Pfad zur „Lichtung der alten Eiche“ – sie ist jetzt sichtbar! Beeil dich, der Abendnebel zieht in 5 Minuten auf.',
          },
        ],
      },
      {
        id: 'rule_inspect_chest',
        name: 'Truhe untersuchen',
        enabled: true,
        once: false,
        trigger: {
          type: 'onCommand',
          entityId: 'item_truhe',
          commandId: 'cmd_untersuchen',
        },
        conditionMode: 'all',
        conditions: [],
        actions: [
          {
            type: 'showMessage',
            title: 'Verschlossene Holztruhe',
            text: 'Ein tiefes Schlüsselloch wartet auf den passenden Schlüssel. Öffne dein Inventar und benutze den „Rostigen Schlüssel“ mit der „Alten Holztruhe“.',
          },
        ],
      },
      {
        id: 'rule_key_on_chest',
        name: 'Schlüssel mit Truhe benutzen',
        enabled: true,
        once: false,
        trigger: {
          type: 'onCommand',
          entityId: 'item_schluessel',
          commandId: 'cmd_benutzen_mit',
          targetItemId: 'item_truhe',
        },
        conditionMode: 'all',
        conditions: [{ type: 'inZone', zoneId: 'zone_lichtung' }],
        actions: [{ type: 'showInput', inputId: 'input_raetsel' }],
      },
      {
        id: 'rule_riddle_correct',
        name: 'Rätsel richtig gelöst (Final)',
        enabled: true,
        once: true,
        trigger: {
          type: 'onInputAnswer',
          inputId: 'input_raetsel',
          matchMode: 'equals',
          expectedAnswer: '42',
        },
        conditionMode: 'all',
        conditions: [],
        actions: [
          { type: 'controlTimer', timerId: 'timer_nebel', command: 'stop' },
          { type: 'setTaskStatus', taskId: 'task_lichtung', status: 'completed' },
          {
            type: 'finishGame',
            title: 'Schatz gefunden!',
            message:
              'Stark! Die Truhe springt auf und enthüllt die Koordinaten des echten Logbuchs unter der alten Eiche.',
            finalCoordinates: 'N 51° 18.842 E 009° 29.415',
          },
        ],
      },
      {
        id: 'rule_riddle_wrong',
        name: 'Rätsel falsch beantwortet',
        enabled: true,
        once: false,
        trigger: {
          type: 'onInputAnswer',
          inputId: 'input_raetsel',
          matchMode: 'notEquals',
          expectedAnswer: '42',
        },
        conditionMode: 'all',
        conditions: [],
        actions: [
          {
            type: 'showMessage',
            title: 'Das Schloss klemmt …',
            text: 'Falsche Zahl! Schau nochmal genau auf den QR-Code vom Wegweiser und probiere es erneut.',
          },
        ],
      },
      {
        id: 'rule_timer_nebel',
        name: 'Abendnebel zieht auf',
        enabled: true,
        once: true,
        trigger: { type: 'onTimerExpire', timerId: 'timer_nebel' },
        conditionMode: 'all',
        conditions: [],
        actions: [
          {
            type: 'showMessage',
            title: 'Der Abendnebel zieht auf!',
            text: 'Die Dämmerung bricht herein, aber du kannst deine Suche natürlich trotzdem fortsetzen!',
          },
        ],
      },
    ],
  };
}
