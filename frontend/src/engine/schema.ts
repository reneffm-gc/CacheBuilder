export const SCHEMA_VERSION = 1 as const;

export interface LatLng {
  lat: number;
  lng: number;
}

export interface CircleZoneShape {
  type: 'circle';
  center: LatLng;
  radiusMeters: number;
}

export interface PolygonZoneShape {
  type: 'polygon';
  points: LatLng[];
}

export type ZoneShape = CircleZoneShape | PolygonZoneShape;

export interface Zone {
  id: string;
  name: string;
  description: string;
  shape: ZoneShape;
  active: boolean;
  visible: boolean;
  showOnMap: boolean;
  color?: string;
  mediaId?: string;
  vibrateOnEnter?: boolean;
  ambientAudioMediaId?: string;
}

export type TaskStatus = 'inactive' | 'active' | 'completed' | 'failed';

export interface GameTask {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  targetZoneId?: string;
}

export interface QrCodeDef {
  id: string;
  label: string;
  code: string;
  description: string;
}

export type VariableType = 'boolean' | 'number' | 'string';
export type VariableValue = boolean | number | string;

export interface VariableDef {
  id: string;
  name: string;
  type: VariableType;
  initialValue: VariableValue;
}

// Wherigo-Bausteine (Stufe 2)
export interface CommandDef {
  id: string;
  label: string;
  requiresTargetItem?: boolean;
  enabled: boolean;
}

export type ItemLocation =
  | { type: 'hidden' }
  | { type: 'inventory' }
  | { type: 'zone'; zoneId: string }
  | { type: 'character'; characterId: string };

export interface GameItem {
  id: string;
  name: string;
  description: string;
  location: ItemLocation;
  visible: boolean;
  mediaId?: string;
  commands: CommandDef[];
}

export interface GameCharacter {
  id: string;
  name: string;
  description: string;
  zoneId?: string;
  visible: boolean;
  mediaId?: string;
  commands: CommandDef[];
}

export interface InputDef {
  id: string;
  name: string;
  prompt: string;
  inputType: 'text' | 'choice';
  choices: string[];
  mediaId?: string;
  caseSensitive?: boolean;
  targetVariableId?: string;
}

export interface TimerDef {
  id: string;
  name: string;
  durationSeconds: number;
  mode: 'countdown' | 'interval';
  autoStart?: boolean;
}

export interface MediaAsset {
  id: string;
  kind: 'image' | 'audio';
  label: string;
  url: string;
  mimeType?: string;
}

// Interaktive Minispiele
export interface LockMinigameConfig {
  type: 'lock';
  wheelMode: 'digits' | 'letters';
  solution: string;
  hint?: string;
}

export interface HotColdMinigameConfig {
  type: 'hotCold';
  targetZoneId?: string;
  targetLat?: number;
  targetLng?: number;
  maxRangeMeters: number;
  triggerRadiusMeters: number;
  soundEnabled?: boolean;
}

export interface UvLightMinigameConfig {
  type: 'uvLight';
  mediaId?: string;
  secretText: string;
  secretXPercent: number;
  secretYPercent: number;
  spotlightRadiusPx?: number;
  verifyCode?: string;
}

export interface HotspotMinigameConfig {
  type: 'hotspot';
  mediaId?: string;
  targetXPercent: number;
  targetYPercent: number;
  radiusPercent: number;
  missMessage?: string;
}

export interface MorseMinigameConfig {
  type: 'morse';
  morseText: string;
  expectedAnswer?: string;
  unitMs?: number;
  showCheatSheet?: boolean;
}

export interface CompassMinigameConfig {
  type: 'compass';
  targetBearingDeg: number;
  toleranceDeg: number;
  holdSeconds?: number;
  hint?: string;
}

export interface ShakeMinigameConfig {
  type: 'shake';
  targetShakes: number;
  sensitivity?: number;
  hint?: string;
}

export interface RadioMinigameConfig {
  type: 'radio';
  minFreqMhz: number;
  maxFreqMhz: number;
  targetFreqMhz: number;
  toleranceMhz: number;
  transmissionText: string;
  verifyCode?: string;
  hint?: string;
}

export interface CipherMinigameConfig {
  type: 'cipher';
  plaintext: string;
  shift: number;
  expectedAnswer?: string;
  showLiveDecode?: boolean;
  hint?: string;
}

export type MinigameConfig =
  | LockMinigameConfig
  | HotColdMinigameConfig
  | UvLightMinigameConfig
  | HotspotMinigameConfig
  | MorseMinigameConfig
  | CompassMinigameConfig
  | ShakeMinigameConfig
  | RadioMinigameConfig
  | CipherMinigameConfig;

export interface MinigameDef {
  id: string;
  name: string;
  prompt: string;
  config: MinigameConfig;
}

// Verzweigende Dialoge
export interface DialogChoiceDef {
  id: string;
  label: string;
  nextNodeId?: string;
  setVariableId?: string;
  setVariableValue?: VariableValue;
}

export interface DialogNodeDef {
  id: string;
  speaker?: string;
  text: string;
  mediaId?: string;
  choices: DialogChoiceDef[];
}

export interface DialogDef {
  id: string;
  name: string;
  startNodeId: string;
  nodes: DialogNodeDef[];
}

// Mehrsprachige Spielinhalte
export interface GameContentTranslation {
  meta?: { title?: string; description?: string; defaultFinishMessage?: string };
  zones?: Record<string, { name?: string; description?: string }>;
  items?: Record<
    string,
    { name?: string; description?: string; commands?: Record<string, string> }
  >;
  characters?: Record<
    string,
    { name?: string; description?: string; commands?: Record<string, string> }
  >;
  tasks?: Record<string, { title?: string; description?: string }>;
  inputs?: Record<string, { name?: string; prompt?: string; choices?: string[] }>;
  minigames?: Record<string, { name?: string; prompt?: string }>;
  dialogs?: Record<
    string,
    {
      name?: string;
      nodes?: Record<
        string,
        { speaker?: string; text?: string; choices?: Record<string, string> }
      >;
    }
  >;
  ruleActions?: Record<string, { title?: string; text?: string; message?: string }>;
}

// Auslöser (Trigger)
export type TriggerDef =
  | { type: 'onGameStart' }
  | { type: 'onZoneEnter'; zoneId: string }
  | { type: 'onZoneExit'; zoneId: string }
  | { type: 'onQrScan'; qrCodeId: string }
  | { type: 'onCommand'; entityId: string; commandId: string; targetItemId?: string }
  | {
      type: 'onInputAnswer';
      inputId: string;
      matchMode: 'any' | 'equals' | 'notEquals';
      expectedAnswer?: string;
    }
  | { type: 'onTimerExpire'; timerId: string }
  | { type: 'onMinigameResult'; minigameId: string; outcome: 'solved' | 'failed' }
  | { type: 'onDialogEnd'; dialogId: string; lastNodeId?: string };

// Bedingungen
export type ComparisonOperator = '==' | '!=' | '>' | '>=' | '<' | '<=';

export type ConditionDef =
  | {
      type: 'variableCompare';
      variableId: string;
      operator: ComparisonOperator;
      value: VariableValue;
    }
  | { type: 'inZone'; zoneId: string; negated?: boolean }
  | { type: 'taskStatus'; taskId: string; status: TaskStatus }
  | { type: 'hasItem'; itemId: string; negated?: boolean }
  | { type: 'timerRunning'; timerId: string; running: boolean }
  | { type: 'characterInZone'; characterId: string; zoneId: string }
  | { type: 'minigameSolved'; minigameId: string; negated?: boolean }
  | {
      type: 'timeWindow';
      startTime?: string;
      endTime?: string;
      daysOfWeek?: number[];
      negated?: boolean;
    }
  | { type: 'allZonesVisited'; zoneIds: string[]; negated?: boolean }
  | { type: 'luaCondition'; code: string };

// Aktionen
export type ActionDef =
  | { type: 'showMessage'; title: string; text: string; mediaId?: string }
  | { type: 'showInput'; inputId: string }
  | { type: 'openMinigame'; minigameId: string }
  | { type: 'startDialog'; dialogId: string }
  | { type: 'addNote'; title: string; text: string }
  | {
      type: 'activateRandomZone';
      zoneIds: string[];
      mode: 'nextUnvisited' | 'any';
      deactivateOthers?: boolean;
    }
  | { type: 'setZoneState'; zoneId: string; active?: boolean; visible?: boolean }
  | { type: 'setTaskStatus'; taskId: string; status: TaskStatus }
  | {
      type: 'setVariable';
      variableId: string;
      operation: 'set' | 'increment' | 'decrement' | 'random';
      value: VariableValue;
      maxValue?: number;
    }
  | { type: 'giveItem'; itemId: string }
  | { type: 'moveItem'; itemId: string; location: ItemLocation; visible?: boolean }
  | { type: 'moveCharacter'; characterId: string; zoneId?: string; visible?: boolean }
  | { type: 'controlTimer'; timerId: string; command: 'start' | 'stop' | 'reset' }
  | { type: 'playAudio'; mediaId: string }
  | { type: 'finishGame'; title: string; message: string; finalCoordinates?: string }
  | { type: 'runLua'; code: string; label?: string };

export interface GameRule {
  id: string;
  name: string;
  enabled: boolean;
  once?: boolean;
  trigger: TriggerDef;
  conditionMode: 'all' | 'any';
  conditions: ConditionDef[];
  actions: ActionDef[];
}

export interface GameMeta {
  title: string;
  description: string;
  author: string;
  difficulty: number;
  terrain: number;
  startLocation: LatLng;
  playAnywhere: boolean;
  completionCodeEnabled?: boolean;
  allowPlayerSimulation?: boolean;
  allowSaveTransfer?: boolean;
  defaultFinalCoordinates?: string;
  defaultFinishMessage?: string;
  createdAt: string;
  updatedAt: string;
}

export type GameStatus = 'draft' | 'published';

export interface GameDefinition {
  id: string;
  ownerId?: number;
  slug: string;
  status?: GameStatus;
  betaToken?: string | null;
  betaPreview?: boolean;
  schemaVersion: typeof SCHEMA_VERSION;
  meta: GameMeta;
  zones: Zone[];
  items: GameItem[];
  characters: GameCharacter[];
  tasks: GameTask[];
  inputs: InputDef[];
  dialogs: DialogDef[];
  minigames: MinigameDef[];
  qrCodes: QrCodeDef[];
  timers: TimerDef[];
  variables: VariableDef[];
  media: MediaAsset[];
  rules: GameRule[];
  luaScript?: string;
  translations?: Partial<Record<'de' | 'en', GameContentTranslation>>;
  stats?: { startsCount: number; completionsCount: number };
  extensions?: Record<string, unknown>;
}

export function generateId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 8);
  const stamp = Date.now().toString(36).slice(-4);
  return `${prefix}_${stamp}${random}`;
}

export function slugifyTitle(title: string): string {
  const normalized = title
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return normalized || 'spiel';
}

export function generateQrCodeValue(prefix = 'CB'): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let part = '';
  for (let i = 0; i < 4; i++) {
    part += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix}-${part}`;
}

export function generateCompletionCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const pick = (len: number) => {
    let out = '';
    for (let i = 0; i < len; i++) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
    return out;
  };
  return `CB-${pick(4)}-${pick(2)}`;
}

export function normalizeGameDefinition(game: GameDefinition): GameDefinition {
  return {
    ...game,
    status: game.status ?? 'draft',
    zones: game.zones ?? [],
    items: game.items ?? [],
    characters: game.characters ?? [],
    tasks: game.tasks ?? [],
    inputs: game.inputs ?? [],
    dialogs: game.dialogs ?? [],
    minigames: game.minigames ?? [],
    qrCodes: game.qrCodes ?? [],
    timers: game.timers ?? [],
    variables: game.variables ?? [],
    media: game.media ?? [],
    rules: game.rules ?? [],
    luaScript: game.luaScript ?? undefined,
    translations: game.translations ?? undefined,
    stats: game.stats ?? undefined,
  };
}

export function createEmptyGame(title = 'Neues Geocaching-Spiel'): GameDefinition {
  const now = new Date().toISOString();
  const id = generateId('game');
  return {
    id,
    slug: `${slugifyTitle(title)}-${id.slice(-4)}`,
    status: 'draft',
    schemaVersion: SCHEMA_VERSION,
    meta: {
      title,
      description: 'Beschreibe hier kurz dein interaktives Spiel.',
      author: 'Cache-Owner',
      difficulty: 2,
      terrain: 2,
      startLocation: { lat: 51.3127, lng: 9.4797 },
      playAnywhere: false,
      completionCodeEnabled: true,
      allowPlayerSimulation: false,
      allowSaveTransfer: true,
      defaultFinalCoordinates: '',
      defaultFinishMessage: 'Herzlichen Glückwunsch! Du hast das Spiel abgeschlossen.',
      createdAt: now,
      updatedAt: now,
    },
    zones: [],
    items: [],
    characters: [],
    tasks: [],
    inputs: [],
    dialogs: [],
    minigames: [],
    qrCodes: [],
    timers: [],
    variables: [],
    media: [],
    rules: [],
  };
}
