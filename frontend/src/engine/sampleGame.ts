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

const DEMO_PARCHMENT_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 240">
    <defs>
      <radialGradient id="parch" cx="50%" cy="50%" r="70%">
        <stop offset="0%" stop-color="#3f3325"/>
        <stop offset="100%" stop-color="#1c1610"/>
      </radialGradient>
    </defs>
    <rect width="400" height="240" fill="url(#parch)"/>
    <rect x="18" y="18" width="364" height="204" rx="10" fill="none" stroke="#6b563b" stroke-width="2" stroke-dasharray="8 6"/>
    <path d="M40 60 H360 M40 96 H320 M40 132 H340 M40 168 H290 M40 200 H350" stroke="#524230" stroke-width="1.5" opacity="0.55"/>
    <circle cx="68" cy="54" r="14" fill="none" stroke="#7c6344" stroke-width="1.5" opacity="0.6"/>
    <path d="M62 54 L68 44 L74 54 L68 64 Z" fill="none" stroke="#7c6344" stroke-width="1.2" opacity="0.6"/>
    <text x="48" y="42" font-family="Georgia,serif" font-size="13" fill="#9c8260" opacity="0.7">Notiz des Försters</text>
    <text x="48" y="192" font-family="Georgia,serif" font-size="11" fill="#826c4f" opacity="0.65">Nur im UV-Licht offenbart sich die Wahrheit ...</text>
  </svg>`
)}`;

const DEMO_TRUNK_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#064e3b"/>
        <stop offset="100%" stop-color="#022c22"/>
      </linearGradient>
      <linearGradient id="bark" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#451a03"/>
        <stop offset="35%" stop-color="#78350f"/>
        <stop offset="70%" stop-color="#5c2d10"/>
        <stop offset="100%" stop-color="#3b1706"/>
      </linearGradient>
    </defs>
    <rect width="400" height="260" fill="url(#bg)"/>
    <ellipse cx="200" cy="248" rx="220" ry="38" fill="#14532d"/>
    <path d="M88 0 C96 70 84 150 66 250 L334 250 C312 150 304 70 314 0 Z" fill="url(#bark)"/>
    <path d="M126 10 Q118 80 132 150 Q120 200 112 245" fill="none" stroke="#3b1706" stroke-width="5" stroke-linecap="round"/>
    <path d="M168 5 Q182 70 162 140 Q176 195 166 245" fill="none" stroke="#451a03" stroke-width="4" stroke-linecap="round"/>
    <path d="M214 8 Q202 82 220 155 Q208 205 218 245" fill="none" stroke="#3b1706" stroke-width="5" stroke-linecap="round"/>
    <path d="M262 10 Q276 62 260 118" fill="none" stroke="#451a03" stroke-width="4" stroke-linecap="round"/>
    <path d="M286 184 Q274 218 292 246" fill="none" stroke="#3b1706" stroke-width="4" stroke-linecap="round"/>
    <!-- Verstecktes Astloch / Schlüsselloch bei x=68% (272), y=58% (151) -->
    <ellipse cx="272" cy="151" rx="26" ry="22" fill="#2c1205" stroke="#92400e" stroke-width="3"/>
    <ellipse cx="272" cy="151" rx="17" ry="14" fill="#090503"/>
    <circle cx="272" cy="148" r="5" fill="#1c1917"/>
    <path d="M270 151 L274 151 L275 160 L269 160 Z" fill="#1c1917"/>
    <!-- Moos-Büschel -->
    <ellipse cx="102" cy="232" rx="34" ry="12" fill="#15803d"/>
    <ellipse cx="298" cy="236" rx="40" ry="11" fill="#166534"/>
    <ellipse cx="145" cy="96" rx="18" ry="6" fill="#166534" opacity="0.65"/>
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
        'Komplettes Demo-Abenteuer mit GPS-Zonen, Charakter, Inventar, QR-Code, Timer, Rätsel-Dialog und allen 5 interaktiven Minispielen (Morse, UV-Lampe, Signal-Detektor, Bild-Hotspot & Zahlenschloss).',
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
      {
        id: 'media_pergament',
        kind: 'image',
        label: 'Alte Pergamentkarte (UV)',
        url: DEMO_PARCHMENT_SVG,
        mimeType: 'image/svg+xml',
      },
      {
        id: 'media_baumstamm',
        kind: 'image',
        label: 'Knorriger Eichenstamm',
        url: DEMO_TRUNK_SVG,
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
        vibrateOnEnter: true,
      },
      {
        id: 'zone_lichtung',
        name: 'Lichtung der alten Eiche',
        description:
          'Die ruhige Lichtung hinter dem Hügel. In der Mitte ragt ein knorriger Eichenstamm empor.',
        shape: {
          type: 'polygon',
          points: [
            { lat: 51.3121, lng: 9.482 },
            { lat: 51.3126, lng: 9.4832 },
            { lat: 51.3118, lng: 9.4835 },
            { lat: 51.3115, lng: 9.4824 },
          ],
        },
        active: false,
        visible: false,
        showOnMap: true,
        color: '#d97706',
        vibrateOnEnter: true,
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
          { id: 'cmd_gespraech', label: 'Ausführlich unterhalten', enabled: true },
          { id: 'cmd_morse', label: 'Morse-Funkspruch anhören', enabled: true },
          { id: 'cmd_kompass', label: 'Kompass-Peilung starten', enabled: true },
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
          { id: 'cmd_schuetteln', label: 'Rost abschütteln', enabled: true },
          {
            id: 'cmd_benutzen_mit',
            label: 'Benutzen mit …',
            requiresTargetItem: true,
            enabled: true,
          },
        ],
      },
      {
        id: 'item_pergament',
        name: 'Alte Pergamentkarte',
        description: 'Eine abgegriffene Karte. Vielleicht verbirgt sie unsichtbare Tinte?',
        location: { type: 'hidden' },
        visible: false,
        mediaId: 'media_pergament',
        commands: [{ id: 'cmd_uv', label: 'Mit UV-Lampe beleuchten', enabled: true }],
      },
      {
        id: 'item_detektor',
        name: 'Signal-Detektor',
        description: 'Ein kompaktes Peilgerät, das stärker piept, je näher du der Lichtung kommst.',
        location: { type: 'hidden' },
        visible: false,
        commands: [{ id: 'cmd_scan', label: 'Signal orten', enabled: true }],
      },
      {
        id: 'item_stamm',
        name: 'Knorriger Eichenstamm',
        description: 'Die uralte Rinde ist voller Furchen und Schatten. Irgendwo gibt es ein Versteck.',
        location: { type: 'zone', zoneId: 'zone_lichtung' },
        visible: true,
        mediaId: 'media_baumstamm',
        commands: [{ id: 'cmd_absuchen', label: 'Stamm absuchen', enabled: true }],
      },
      {
        id: 'item_truhe',
        name: 'Alte Holztruhe',
        description: 'Eine wetterfeste Truhe mit Zahlenschloss und rostigem Schlüsselloch.',
        location: { type: 'zone', zoneId: 'zone_lichtung' },
        visible: false,
        commands: [
          { id: 'cmd_untersuchen', label: 'Untersuchen', enabled: true },
          { id: 'cmd_schloss', label: 'Zahlenschloss öffnen', enabled: true },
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
        title: 'Morse-Spruch, Schlüssel & QR-Plakette',
        description:
          'Sprich mit dem Förster, hör den Morse-Funkspruch an, nimm den Schlüssel auf und scanne die QR-Plakette (Testcode: EICHE-42).',
        status: 'inactive',
      },
      {
        id: 'task_lichtung',
        title: 'Finde & öffne die Truhe auf der Lichtung',
        description:
          'Nutze den Signal-Detektor zur Lichtung, suche den Eichenstamm ab und öffne das Zahlenschloss der Truhe (Code aus dem UV-Pergament).',
        status: 'inactive',
        targetZoneId: 'zone_lichtung',
      },
    ],
    inputs: [
      {
        id: 'input_raetsel',
        name: 'Das Eichen-Rätsel',
        prompt: 'Fast geschafft! Welche Zahl verbirgt sich auf der Wegweiser-Plakette?',
        inputType: 'choice',
        choices: ['21', '42', '84'],
        mediaId: 'media_eiche',
      },
    ],
    dialogs: [
      {
        id: 'dlg_foerster',
        name: 'Gespräch mit dem Förster',
        startNodeId: 'dlg_n1',
        nodes: [
          {
            id: 'dlg_n1',
            speaker: 'Alter Förster',
            text: 'Seit über vierzig Jahren hüte ich diese alte Eiche. Was möchtest du wissen?',
            mediaId: 'media_eiche',
            choices: [
              { id: 'dlg_c1', label: 'Erzähl mir die Legende!', nextNodeId: 'dlg_n2' },
              { id: 'dlg_c2', label: 'Wo finde ich die Truhe?', nextNodeId: 'dlg_n3' },
            ],
          },
          {
            id: 'dlg_n2',
            speaker: 'Alter Förster',
            text: 'Ein alter Geocacher versteckte hier einst ein Logbuch. Nur wer Morsezeichen, UV-Licht und den Kompass meistert, findet es!',
            choices: [{ id: 'dlg_c3', label: 'Danke für die Geschichte!' }],
          },
          {
            id: 'dlg_n3',
            speaker: 'Alter Förster',
            text: 'Peile nach Südosten (135°) zur Lichtung. Scanne die QR-Plakette und suche das Astloch im knorrigen Stamm!',
            choices: [{ id: 'dlg_c4', label: 'Ich mache mich auf den Weg.' }],
          },
        ],
      },
    ],
    minigames: [
      {
        id: 'mg_morse',
        name: 'Morse-Funkspruch',
        prompt: 'Aus dem Funkgerät des Försters tönt ein Morsezeichen. Welches Wort wird gesendet?',
        config: {
          type: 'morse',
          morseText: 'EICHE',
          expectedAnswer: 'EICHE',
          unitMs: 160,
          showCheatSheet: true,
        },
      },
      {
        id: 'mg_uv',
        name: 'UV-Geheimschrift',
        prompt: 'Fahre mit der UV-Lampe über das alte Pergament und lies den geheimen Code ab.',
        config: {
          type: 'uvLight',
          mediaId: 'media_pergament',
          secretText: 'CODE: 427',
          secretXPercent: 62,
          secretYPercent: 46,
          spotlightRadiusPx: 64,
          verifyCode: '427',
        },
      },
      {
        id: 'mg_hotcold',
        name: 'Signal-Detektor',
        prompt: 'Folge dem stärker werdenden Signal bis zur Lichtung der alten Eiche.',
        config: {
          type: 'hotCold',
          targetZoneId: 'zone_lichtung',
          maxRangeMeters: 250,
          triggerRadiusMeters: 50,
          soundEnabled: true,
        },
      },
      {
        id: 'mg_hotspot',
        name: 'Versteck am Eichenstamm',
        prompt: 'Tippe genau auf das dunkle Versteck in der Rinde der alten Eiche.',
        config: {
          type: 'hotspot',
          mediaId: 'media_baumstamm',
          targetXPercent: 68,
          targetYPercent: 58,
          radiusPercent: 14,
          missMessage: 'Hier ist nur moosige Rinde – suche weiter nach dem dunklen Astloch!',
        },
      },
      {
        id: 'mg_lock',
        name: 'Zahlenschloss der Truhe',
        prompt: 'Drehe die drei Zahlenräder auf den geheimen Code aus der UV-Schrift.',
        config: {
          type: 'lock',
          wheelMode: 'digits',
          solution: '427',
          hint: 'Schau mit der UV-Lampe auf die Alte Pergamentkarte.',
        },
      },
      {
        id: 'mg_compass',
        name: 'Kompass-Peilung zur Eiche',
        prompt: 'Richte dich genau nach Südosten (135°) aus, um das Signal der Lichtung aufzufangen.',
        config: {
          type: 'compass',
          targetBearingDeg: 135,
          toleranceDeg: 20,
          holdSeconds: 2,
          hint: 'Südosten liegt genau zwischen Osten (90°) und Süden (180°).',
        },
      },
      {
        id: 'mg_shake',
        name: 'Rost abschütteln',
        prompt: 'Schüttle dein Smartphone 6 Mal kräftig, um den alten Schlüssel gängig zu machen!',
        config: {
          type: 'shake',
          targetShakes: 6,
          sensitivity: 14,
          hint: 'Am Computer kannst du einfach auf den Schüttel-Button tippen.',
        },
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
            text: 'Schau im Tab „Hier“ vorbei: Sprich mit dem Alten Förster, hör seinen Morse-Funkspruch an, nimm den Schlüssel mit und scanne die QR-Plakette (Testcode: EICHE-42).',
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
            text: '„Nimm den rostigen Schlüssel mit! Und lausch einmal meinem Morse-Funkspruch – wenn du ihn entschlüsselst, bekommst du meine alte Pergamentkarte.“',
            mediaId: 'media_eiche',
          },
        ],
      },
      {
        id: 'rule_morse_open',
        name: 'Morse-Funkspruch starten',
        enabled: true,
        once: false,
        trigger: {
          type: 'onCommand',
          entityId: 'char_foerster',
          commandId: 'cmd_morse',
        },
        conditionMode: 'all',
        conditions: [],
        actions: [{ type: 'openMinigame', minigameId: 'mg_morse' }],
      },
      {
        id: 'rule_morse_solved',
        name: 'Morse-Funkspruch gelöst',
        enabled: true,
        once: true,
        trigger: { type: 'onMinigameResult', minigameId: 'mg_morse', outcome: 'solved' },
        conditionMode: 'all',
        conditions: [],
        actions: [
          { type: 'giveItem', itemId: 'item_pergament' },
          {
            type: 'showMessage',
            title: 'Pergamentkarte erhalten!',
            text: '„EICHE“ stimmt! Der Förster überreicht dir die Alte Pergamentkarte. Beleuchte sie im Inventar mit deiner UV-Lampe!',
            mediaId: 'media_pergament',
          },
        ],
      },
      {
        id: 'rule_uv_open',
        name: 'UV-Lampe auf Pergament',
        enabled: true,
        once: false,
        trigger: {
          type: 'onCommand',
          entityId: 'item_pergament',
          commandId: 'cmd_uv',
        },
        conditionMode: 'all',
        conditions: [],
        actions: [{ type: 'openMinigame', minigameId: 'mg_uv' }],
      },
      {
        id: 'rule_uv_solved',
        name: 'UV-Geheimcode erkannt',
        enabled: true,
        once: true,
        trigger: { type: 'onMinigameResult', minigameId: 'mg_uv', outcome: 'solved' },
        conditionMode: 'all',
        conditions: [],
        actions: [
          {
            type: 'addNote',
            title: 'UV-Geheimcode',
            text: 'Zahlenschloss der Truhe: 427',
          },
          {
            type: 'showMessage',
            title: 'Geheimcode notiert!',
            text: 'In leuchtender UV-Tinte stand „427“. Der Code liegt jetzt automatisch in deinem Notizbuch!',
          },
        ],
      },
      {
        id: 'rule_dialog_open',
        name: 'Förster-Gespräch starten',
        enabled: true,
        once: false,
        trigger: {
          type: 'onCommand',
          entityId: 'char_foerster',
          commandId: 'cmd_gespraech',
        },
        conditionMode: 'all',
        conditions: [],
        actions: [{ type: 'startDialog', dialogId: 'dlg_foerster' }],
      },
      {
        id: 'rule_compass_open',
        name: 'Kompass-Peilung starten',
        enabled: true,
        once: false,
        trigger: {
          type: 'onCommand',
          entityId: 'char_foerster',
          commandId: 'cmd_kompass',
        },
        conditionMode: 'all',
        conditions: [],
        actions: [{ type: 'openMinigame', minigameId: 'mg_compass' }],
      },
      {
        id: 'rule_compass_solved',
        name: 'Kompass-Peilung gelöst',
        enabled: true,
        once: true,
        trigger: { type: 'onMinigameResult', minigameId: 'mg_compass', outcome: 'solved' },
        conditionMode: 'all',
        conditions: [],
        actions: [
          {
            type: 'addNote',
            title: 'Peilung Südosten',
            text: 'Richtung 135° bestätigt – Lichtung liegt südöstlich!',
          },
          {
            type: 'showMessage',
            title: 'Richtung stimmt!',
            text: 'Du hast genau 135° Südosten angepeilt! Der Hinweis wurde in deinem Notizbuch gespeichert.',
          },
        ],
      },
      {
        id: 'rule_shake_open',
        name: 'Schlüssel schütteln',
        enabled: true,
        once: false,
        trigger: {
          type: 'onCommand',
          entityId: 'item_schluessel',
          commandId: 'cmd_schuetteln',
        },
        conditionMode: 'all',
        conditions: [],
        actions: [{ type: 'openMinigame', minigameId: 'mg_shake' }],
      },
      {
        id: 'rule_shake_solved',
        name: 'Schlüssel gereinigt',
        enabled: true,
        once: true,
        trigger: { type: 'onMinigameResult', minigameId: 'mg_shake', outcome: 'solved' },
        conditionMode: 'all',
        conditions: [],
        actions: [
          {
            type: 'showMessage',
            title: 'Blitzblank!',
            text: 'Der alte Rost ist abgefallen – der Schlüssel passt jetzt perfekt ins Schloss der Holztruhe!',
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
          { type: 'giveItem', itemId: 'item_detektor' },
          { type: 'controlTimer', timerId: 'timer_nebel', command: 'start' },
          {
            type: 'showMessage',
            title: 'Hinweis & Signal-Detektor freigeschaltet!',
            text: 'Die Plakette verrät den Weg zur „Lichtung der alten Eiche“. Du hast außerdem den Signal-Detektor im Inventar erhalten. Beeil dich, der Abendnebel zieht in 5 Minuten auf!',
          },
        ],
      },
      {
        id: 'rule_hotcold_open',
        name: 'Signal-Detektor starten',
        enabled: true,
        once: false,
        trigger: {
          type: 'onCommand',
          entityId: 'item_detektor',
          commandId: 'cmd_scan',
        },
        conditionMode: 'all',
        conditions: [],
        actions: [{ type: 'openMinigame', minigameId: 'mg_hotcold' }],
      },
      {
        id: 'rule_hotcold_solved',
        name: 'Signal geortet',
        enabled: true,
        once: true,
        trigger: { type: 'onMinigameResult', minigameId: 'mg_hotcold', outcome: 'solved' },
        conditionMode: 'all',
        conditions: [],
        actions: [
          {
            type: 'showMessage',
            title: 'Signalquelle erreicht!',
            text: 'Der Detektor schlägt voll aus! Du bist nah genug an der Lichtung – betritt die Zone und suche den knorrigen Eichenstamm ab.',
          },
        ],
      },
      {
        id: 'rule_hotspot_open',
        name: 'Eichenstamm absuchen',
        enabled: true,
        once: false,
        trigger: {
          type: 'onCommand',
          entityId: 'item_stamm',
          commandId: 'cmd_absuchen',
        },
        conditionMode: 'all',
        conditions: [],
        actions: [{ type: 'openMinigame', minigameId: 'mg_hotspot' }],
      },
      {
        id: 'rule_hotspot_solved',
        name: 'Truhe im Stamm entdeckt',
        enabled: true,
        once: true,
        trigger: { type: 'onMinigameResult', minigameId: 'mg_hotspot', outcome: 'solved' },
        conditionMode: 'all',
        conditions: [],
        actions: [
          {
            type: 'moveItem',
            itemId: 'item_truhe',
            location: { type: 'zone', zoneId: 'zone_lichtung' },
            visible: true,
          },
          {
            type: 'showMessage',
            title: 'Geheimversteck gefunden!',
            text: 'Hinter dem dunklen Astloch kommt die Alte Holztruhe zum Vorschein! Öffne jetzt ihr Zahlenschloss oder benutze den Rostigen Schlüssel mit ihr.',
            mediaId: 'media_baumstamm',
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
            text: 'Ein dreistelliges Zahlenschloss sichert den Deckel. Tippe auf „Zahlenschloss öffnen“ oder benutze den Rostigen Schlüssel mit der Truhe.',
          },
        ],
      },
      {
        id: 'rule_lock_open_cmd',
        name: 'Zahlenschloss direkt öffnen',
        enabled: true,
        once: false,
        trigger: {
          type: 'onCommand',
          entityId: 'item_truhe',
          commandId: 'cmd_schloss',
        },
        conditionMode: 'all',
        conditions: [],
        actions: [{ type: 'openMinigame', minigameId: 'mg_lock' }],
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
        actions: [{ type: 'openMinigame', minigameId: 'mg_lock' }],
      },
      {
        id: 'rule_lock_solved',
        name: 'Zahlenschloss geknackt',
        enabled: true,
        once: false,
        trigger: { type: 'onMinigameResult', minigameId: 'mg_lock', outcome: 'solved' },
        conditionMode: 'all',
        conditions: [],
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
    translations: {
      en: {
        meta: {
          title: 'The Secret of the Old Oak',
          description:
            'Complete demo adventure featuring GPS zones, character & branching dialog, inventory, QR code, timer, notebook, and all 7 interactive minigames (Morse, UV light, signal detector, image hotspot, lock, compass & shake).',
          defaultFinishMessage: 'You unlocked the secret of the old oak!',
        },
        zones: {
          zone_wegweiser: {
            name: 'Old Signpost',
            description:
              'Here stands the weathered wooden signpost. An old forester leans against it and a QR plaque gleams in the moss.',
          },
          zone_lichtung: {
            name: 'Clearing of the Old Oak',
            description:
              'The quiet clearing behind the hill. In its center rises a gnarled oak trunk.',
          },
        },
        characters: {
          char_foerster: {
            name: 'Old Forester',
            description: 'He knows every trail around the old oak and seems mysterious.',
            commands: {
              cmd_sprechen: 'Talk',
              cmd_gespraech: 'Have a chat',
              cmd_morse: 'Listen to Morse broadcast',
              cmd_kompass: 'Start compass bearing',
            },
          },
        },
        items: {
          item_schluessel: {
            name: 'Rusty Key',
            description: 'A heavy iron key with an acorn shaped on its handle.',
            commands: {
              cmd_nehmen: 'Take',
              cmd_schuetteln: 'Shake off rust',
              cmd_benutzen_mit: 'Use with…',
            },
          },
          item_pergament: {
            name: 'Old Parchment Map',
            description: 'A worn map. Could it hide invisible ink?',
            commands: { cmd_uv: 'Shine UV light' },
          },
          item_detektor: {
            name: 'Signal Detector',
            description: 'A compact beacon that beeps faster as you approach the clearing.',
            commands: { cmd_scan: 'Locate signal' },
          },
          item_stamm: {
            name: 'Gnarled Oak Trunk',
            description: 'Ancient bark full of grooves and shadows. Something is hidden here.',
            commands: { cmd_absuchen: 'Search trunk' },
          },
          item_truhe: {
            name: 'Old Wooden Chest',
            description: 'A weatherproof chest with a combination lock and rusty keyhole.',
            commands: {
              cmd_untersuchen: 'Inspect',
              cmd_schloss: 'Open combination lock',
            },
          },
        },
        tasks: {
          task_wegweiser: {
            title: 'Find the old signpost',
            description: 'Walk into the green zone marked on the map.',
          },
          task_qr: {
            title: 'Morse code, key & QR plaque',
            description:
              'Talk to the forester, decode the Morse message, pick up the key and scan the QR plaque (test code: EICHE-42).',
          },
          task_lichtung: {
            title: 'Find & open the chest at the clearing',
            description:
              'Follow the signal detector to the clearing, inspect the oak trunk and open the chest lock (code from UV parchment).',
          },
        },
        inputs: {
          input_raetsel: {
            name: 'The Oak Riddle',
            prompt: 'Almost there! Which number is hidden on the signpost plaque?',
          },
        },
        dialogs: {
          dlg_foerster: {
            name: 'Conversation with the Forester',
            nodes: {
              dlg_n1: {
                speaker: 'Old Forester',
                text: 'For over forty years I have watched over this old oak. What would you like to know?',
                choices: {
                  dlg_c1: 'Tell me the legend!',
                  dlg_c2: 'Where is the chest?',
                },
              },
              dlg_n2: {
                speaker: 'Old Forester',
                text: 'An old geocacher once hid a logbook here. Only those who master Morse code, UV light, and the compass find it!',
                choices: { dlg_c3: 'Thanks for the story!' },
              },
              dlg_n3: {
                speaker: 'Old Forester',
                text: 'Aim southeast (135°) toward the clearing. Scan the QR plaque and search the knothole in the gnarled trunk!',
                choices: { dlg_c4: 'I will head there now.' },
              },
            },
          },
        },
        minigames: {
          mg_morse: {
            name: 'Morse Broadcast',
            prompt: 'A Morse signal echoes from the forester’s radio. Which word is being sent?',
          },
          mg_uv: {
            name: 'UV Secret Script',
            prompt: 'Move the UV light over the old parchment to read the secret code.',
          },
          mg_hotcold: {
            name: 'Signal Detector',
            prompt: 'Follow the intensifying signal to the clearing of the old oak.',
          },
          mg_hotspot: {
            name: 'Hidden Spot on the Trunk',
            prompt: 'Tap directly on the dark hiding spot in the oak bark.',
          },
          mg_lock: {
            name: 'Chest Combination Lock',
            prompt: 'Turn the three digit wheels to the secret code from the UV script.',
          },
          mg_compass: {
            name: 'Compass Bearing to the Oak',
            prompt: 'Turn precisely southeast (135°) to catch the clearing signal.',
          },
          mg_shake: {
            name: 'Shake off the Rust',
            prompt: 'Shake your smartphone 6 times firmly to loosen the old key!',
          },
        },
        ruleActions: {
          'rule_start:0': {
            title: 'Welcome to the trail!',
            text: 'An old geocacher left final clues behind. First walk to the "Old Signpost" (green zone on the map).',
          },
          'rule_enter_wegweiser:0': {
            title: 'You found the signpost!',
            text: 'Check the "Here" tab: talk to the Old Forester, listen to his Morse broadcast, pick up the key and scan the QR plaque (test code: EICHE-42).',
          },
          'rule_uv_solved:0': {
            title: 'UV secret code',
            text: 'Chest combination lock: 427',
          },
          'rule_uv_solved:1': {
            title: 'Secret code noted!',
            text: 'Glowing UV ink revealed "427". The code has been saved to your notebook automatically!',
          },
        },
      },
    },
  };
}
