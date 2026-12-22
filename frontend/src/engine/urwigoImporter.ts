import {
  SCHEMA_VERSION,
  slugifyTitle,
  type ActionDef,
  type CommandDef,
  type ComparisonOperator,
  type ConditionDef,
  type DialogDef,
  type DialogNodeDef,
  type GameCharacter,
  type GameDefinition,
  type GameItem,
  type GameRule,
  type GameTask,
  type InputDef,
  type ItemLocation,
  type LatLng,
  type TimerDef,
  type TriggerDef,
  type VariableDef,
  type VariableType,
  type VariableValue,
  type Zone,
} from './schema';
import { getDirectChild, getDirectChildren, getInnerText, parseXml, type XmlNode } from './simpleXml';

export interface UrwigoMediaRef {
  placeholderId: string;
  label: string;
  filename: string;
  kind: 'image' | 'audio';
}

export interface UrwigoImportReport {
  title: string;
  zonesCount: number;
  itemsCount: number;
  charactersCount: number;
  tasksCount: number;
  inputsCount: number;
  dialogsCount: number;
  timersCount: number;
  variablesCount: number;
  rulesCount: number;
  mediaReferencedCount: number;
  mediaImportedCount: number;
  missingMedia: string[];
  warnings: string[];
}

export interface UrwigoConversionResult {
  game: GameDefinition;
  mediaRefs: UrwigoMediaRef[];
  report: UrwigoImportReport;
}

const ZONE_PALETTE = [
  '#059669',
  '#0284c7',
  '#0891b2',
  '#d97706',
  '#0ea5e9',
  '#7c3aed',
  '#9333ea',
  '#ea580c',
  '#16a34a',
  '#dc2626',
];

const GC_COORD_REGEX = /[NS]\s*\d{1,2}°\s*\d{1,2}[.,]\d{2,3}'?\s+[EW]\s*\d{1,3}°\s*\d{1,2}[.,]\d{2,3}'?/i;

function slugId(prefix: string, raw: string, index: number): string {
  const cleaned = slugifyTitle(raw).replace(/-/g, '_').slice(0, 28);
  return `${prefix}_${cleaned || 'obj'}_${index}`;
}

function formatGcCoords(lat: number, lng: number): string {
  const latHemi = lat >= 0 ? 'N' : 'S';
  const lngHemi = lng >= 0 ? 'E' : 'W';
  const absLat = Math.abs(lat);
  const absLng = Math.abs(lng);
  const latDeg = Math.floor(absLat);
  const lngDeg = Math.floor(absLng);
  const latMin = (absLat - latDeg) * 60;
  const lngMin = (absLng - lngDeg) * 60;
  return `${latHemi} ${String(latDeg).padStart(2, '0')}° ${latMin.toFixed(3).padStart(6, '0')} ${lngHemi} ${String(lngDeg).padStart(3, '0')}° ${lngMin.toFixed(3).padStart(6, '0')}`;
}

function getZoneCentroid(points: LatLng[]): LatLng | null {
  if (points.length === 0) return null;
  let lat = 0;
  let lng = 0;
  for (const p of points) {
    lat += p.lat;
    lng += p.lng;
  }
  return {
    lat: Number((lat / points.length).toFixed(6)),
    lng: Number((lng / points.length).toFixed(6)),
  };
}

function makeSafeId(prefix: string, key: string): string {
  return `${prefix}_${key.replace(/[^a-zA-Z0-9_]/g, '_')}`;
}

export function convertUrwigoXml(
  xmlText: string,
  options?: { sanitizeTrademark?: boolean }
): UrwigoConversionResult {
  const sanitizeTrademark = options?.sanitizeTrademark !== false;
  const root = parseXml(xmlText);
  if (root.localName !== 'WigoCartridge') {
    throw new Error('Datei ist keine gültige Urwigo-Cartridge (WigoCartridge nicht gefunden).');
  }

  const warningSet = new Set<string>();
  const warnings: string[] = [];
  const warn = (msg: string) => {
    if (!warningSet.has(msg)) {
      warningSet.add(msg);
      warnings.push(msg);
    }
  };

  let sanitizedCount = 0;
  const cleanText = (raw: string): string => {
    const trimmed = raw.trim();
    if (!sanitizeTrademark || !trimmed) return trimmed;
    let next = trimmed;
    next = next.replace(/wherigo[\s-]*log[\s-]*code/gi, () => {
      sanitizedCount++;
      return 'Abschluss-Code';
    });
    next = next.replace(/wherigo[\s-]*cache/gi, () => {
      sanitizedCount++;
      return 'GPS-Abenteuer';
    });
    next = next.replace(/wherigo/gi, () => {
      sanitizedCount++;
      return 'GPS-Abenteuer';
    });
    return next;
  };

  // Pass 1: Build global key -> XmlNode lookup map
  const keyMap = new Map<string, XmlNode>();
  const indexKeys = (node: XmlNode) => {
    if (node.attrs.key && !keyMap.has(node.attrs.key)) {
      keyMap.set(node.attrs.key, node);
    }
    for (const child of node.children) {
      indexKeys(child);
    }
  };
  indexKeys(root);

  const resolve = (node: XmlNode | undefined): XmlNode | null => {
    if (!node) return null;
    if (node.attrs.ref) return keyMap.get(node.attrs.ref) ?? null;
    if (node.attrs['xsi:nil'] === 'true') return null;
    return node;
  };

  const readWrapperNode = (parent: XmlNode, childName: string): XmlNode | null => {
    const wrapper = getDirectChild(parent, childName);
    if (!wrapper) return null;
    if (wrapper.attrs['xsi:nil'] === 'true') return null;
    if (wrapper.children.length > 0) {
      return resolve(wrapper.children[0]);
    }
    return wrapper;
  };

  const readString = (parent: XmlNode, childName: string): string => {
    const wrapper = getDirectChild(parent, childName);
    if (!wrapper || wrapper.attrs['xsi:nil'] === 'true') return '';
    return cleanText(getInnerText(wrapper));
  };

  const readRawString = (parent: XmlNode, childName: string): string => {
    const wrapper = getDirectChild(parent, childName);
    if (!wrapper || wrapper.attrs['xsi:nil'] === 'true') return '';
    return getInnerText(wrapper).trim();
  };

  const readBool = (parent: XmlNode, childName: string, fallback = false): boolean => {
    const raw = readRawString(parent, childName).toLowerCase();
    if (raw === 'true') return true;
    if (raw === 'false') return false;
    return fallback;
  };

  const readNumber = (parent: XmlNode, childName: string, fallback = 0): number => {
    const raw = readRawString(parent, childName);
    if (!raw) return fallback;
    const n = Number(raw.replace(',', '.'));
    return Number.isFinite(n) ? n : fallback;
  };

  // Pass 2: Extract Media
  const mediaRefs: UrwigoMediaRef[] = [];
  const mediaKeyToId = new Map<string, string>();
  const registerMediaNode = (node: XmlNode): string | undefined => {
    const resolved = resolve(node);
    if (!resolved || resolved.localName !== 'WigoMedia') return undefined;
    const key = resolved.attrs.key;
    if (key && mediaKeyToId.has(key)) {
      return mediaKeyToId.get(key);
    }
    const resourcesWrapper = getDirectChild(resolved, 'Resources');
    const firstResource = resourcesWrapper ? getDirectChild(resourcesWrapper, 'WigoResource') : undefined;
    const filename = firstResource ? readRawString(firstResource, 'Filename') : '';
    if (!filename) return undefined;

    const mediaTypeRaw = readRawString(resolved, 'Type').toLowerCase();
    const ext = filename.split('.').pop()?.toLowerCase() ?? '';
    const isAudio =
      mediaTypeRaw.includes('sound') ||
      mediaTypeRaw.includes('audio') ||
      ['mp3', 'wav', 'ogg', 'm4a', 'fdl'].includes(ext);
    const id = key ? makeSafeId('media', key) : `media_idx_${mediaRefs.length + 1}`;
    const label = readString(resolved, 'Name') || filename.replace(/\.[^.]+$/, '');
    mediaRefs.push({
      placeholderId: id,
      label,
      filename,
      kind: isAudio ? 'audio' : 'image',
    });
    if (key) mediaKeyToId.set(key, id);
    return id;
  };

  const resolveMediaId = (parent: XmlNode, childName: string): string | undefined => {
    const inner = readWrapperNode(parent, childName);
    if (!inner) return undefined;
    return registerMediaNode(inner);
  };

  // Register cartridge icon/image and all WigoMedia entries
  const cartridgeIconMediaId =
    resolveMediaId(root, 'Image') || resolveMediaId(root, 'Icon');
  for (const node of keyMap.values()) {
    if (node.localName === 'WigoMedia') {
      registerMediaNode(node);
    }
  }

  // Extract Zones
  const zones: Zone[] = [];
  const zoneKeyToId = new Map<string, string>();
  const zoneNodes = Array.from(keyMap.values()).filter((n) => n.localName === 'WigoZone');

  zoneNodes.forEach((node, idx) => {
    const key = node.attrs.key;
    const name = readString(node, 'Name') || `Zone ${idx + 1}`;
    const description = readString(node, 'Description');
    const origActive = readBool(node, 'Active', false);
    const origVisible = readBool(node, 'Visible', true);

    const points: LatLng[] = [];
    for (const ptWrapper of getDirectChildren(node, 'Points')) {
      const coord = getDirectChild(ptWrapper, 'WigoCoordinate');
      if (!coord) continue;
      const lat = readNumber(coord, 'Latitude', NaN);
      const lngNode = getDirectChild(coord, 'Longtitude') ?? getDirectChild(coord, 'Longitude');
      const lng = lngNode ? Number(getInnerText(lngNode).trim().replace(',', '.')) : NaN;
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        points.push({
          lat: Number(lat.toFixed(7)),
          lng: Number(lng.toFixed(7)),
        });
      }
    }

    if (points.length < 3) {
      const origPt = readWrapperNode(node, 'OriginalPoint');
      if (origPt && origPt.localName === 'WigoCoordinate') {
        const lat = readNumber(origPt, 'Latitude', NaN);
        const lngNode = getDirectChild(origPt, 'Longtitude') ?? getDirectChild(origPt, 'Longitude');
        const lng = lngNode ? Number(getInnerText(lngNode).trim().replace(',', '.')) : NaN;
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          // Fallback circle if fewer than 3 polygon vertices exist
          const id = key ? makeSafeId('zone', key) : slugId('zone', name, idx);
          zoneKeyToId.set(key, id);
          zones.push({
            id,
            name,
            description,
            shape: { type: 'circle', center: { lat, lng }, radiusMeters: 25 },
            active: origActive,
            visible: origActive && origVisible,
            showOnMap: origVisible,
            color: ZONE_PALETTE[idx % ZONE_PALETTE.length],
            mediaId: resolveMediaId(node, 'Image') || resolveMediaId(node, 'Icon'),
            vibrateOnEnter: true,
          });
          return;
        }
      }
      warn(`Zone „${name}“ hat weniger als 3 Koordinatenpunkte und wurde übersprungen.`);
      return;
    }

    const id = key ? makeSafeId('zone', key) : slugId('zone', name, idx);
    zoneKeyToId.set(key, id);
    zones.push({
      id,
      name,
      description,
      shape: { type: 'polygon', points },
      active: origActive,
      visible: origActive && origVisible,
      showOnMap: origVisible,
      color: ZONE_PALETTE[idx % ZONE_PALETTE.length],
      mediaId: resolveMediaId(node, 'Image') || resolveMediaId(node, 'Icon'),
      vibrateOnEnter: true,
    });
  });

  // Extract Variables
  const variables: VariableDef[] = [];
  const varKeyToId = new Map<string, string>();
  const varNodes = Array.from(keyMap.values()).filter((n) => n.localName === 'WigoVariable');
  varNodes.forEach((node, idx) => {
    const key = node.attrs.key;
    const name = readString(node, 'Name') || `Variable ${idx + 1}`;
    const rawType = readRawString(node, 'Type').toLowerCase();
    const rawVal = readRawString(node, 'InitialValue') || readRawString(node, 'Value');
    let type: VariableType = 'string';
    let initialValue: VariableValue = rawVal;
    if (rawType.includes('bool') || rawVal.toLowerCase() === 'true' || rawVal.toLowerCase() === 'false') {
      type = 'boolean';
      initialValue = rawVal.toLowerCase() === 'true';
    } else if (rawType.includes('num') || rawType.includes('int') || rawType.includes('double')) {
      type = 'number';
      initialValue = Number(rawVal.replace(',', '.')) || 0;
    }
    const id = key ? makeSafeId('var', key) : slugId('var', name, idx);
    varKeyToId.set(key, id);
    variables.push({ id, name, type, initialValue });
  });

  // Extract Timers
  const timers: TimerDef[] = [];
  const timerKeyToId = new Map<string, string>();
  const timerNodes = Array.from(keyMap.values()).filter((n) => n.localName === 'WigoTimer');
  timerNodes.forEach((node, idx) => {
    const key = node.attrs.key;
    const name = readString(node, 'Name') || `Timer ${idx + 1}`;
    const duration = Math.max(1, Math.round(readNumber(node, 'Duration', 60)));
    const modeRaw = readRawString(node, 'Type').toLowerCase();
    const mode = modeRaw.includes('interval') ? 'interval' : 'countdown';
    const id = key ? makeSafeId('timer', key) : slugId('timer', name, idx);
    timerKeyToId.set(key, id);
    timers.push({ id, name, durationSeconds: duration, mode, autoStart: false });
  });

  // Extract Tasks
  const tasks: GameTask[] = [];
  const taskKeyToId = new Map<string, string>();
  const taskNodes = Array.from(keyMap.values()).filter((n) => n.localName === 'WigoTask');
  taskNodes.forEach((node, idx) => {
    const key = node.attrs.key;
    const title = readString(node, 'Name') || `Aufgabe ${idx + 1}`;
    const description = readString(node, 'Description');
    const active = readBool(node, 'Active', false);
    const complete = readBool(node, 'Complete', false);
    const id = key ? makeSafeId('task', key) : slugId('task', title, idx);
    taskKeyToId.set(key, id);
    tasks.push({
      id,
      title,
      description,
      status: complete ? 'completed' : active ? 'active' : 'inactive',
    });
  });

  // Detect redundant Urwigo "Unlock Code" boilerplate items
  const isUnlockCodeBoilerplate = (itemNode: XmlNode): boolean => {
    const name = readRawString(itemNode, 'Name').toLowerCase();
    if (!name.includes('unlock') && !name.includes('completion')) return false;
    const xmlDump = JSON.stringify(itemNode);
    return xmlDump.includes('CompletionCode');
  };

  // Helper to check if an EventAction node has enabled sub-actions
  const getEnabledActions = (eventWrapper: XmlNode | undefined): XmlNode[] => {
    if (!eventWrapper) return [];
    const evNode =
      eventWrapper.localName === 'EventAction' || eventWrapper.localName === 'DoAction'
        ? eventWrapper
        : getDirectChild(eventWrapper, 'EventAction') ?? getDirectChild(eventWrapper, 'DoAction');
    if (!evNode) return [];
    if (getDirectChild(evNode, 'Enabled') && !readBool(evNode, 'Enabled', true)) return [];
    const out: XmlNode[] = [];
    for (const actWrap of getDirectChildren(evNode, 'Actions')) {
      for (const act of actWrap.children) {
        if (getDirectChild(act, 'Enabled') && !readBool(act, 'Enabled', true)) continue;
        out.push(act);
      }
    }
    return out;
  };

  // Extract Characters first (so item locations can reference character IDs)
  const characters: GameCharacter[] = [];
  const charKeyToId = new Map<string, string>();
  const charCommandMap = new Map<string, { clickCmdId?: string; cmdKeyToId: Map<string, string> }>();
  const charNodes = Array.from(keyMap.values()).filter((n) => n.localName === 'WigoCharacter');
  charNodes.forEach((node, idx) => {
    const key = node.attrs.key;
    const name = readString(node, 'Name') || `Charakter ${idx + 1}`;
    const description = readString(node, 'Description');
    const visible = readBool(node, 'Visible', true);
    const id = key ? makeSafeId('char', key) : slugId('char', name, idx);
    charKeyToId.set(key, id);

    let zoneId: string | undefined;
    const loc = readWrapperNode(node, 'ObjectLocation');
    if (loc) {
      const container = readWrapperNode(loc, 'Container');
      if (container && container.localName === 'WigoZone') {
        zoneId = zoneKeyToId.get(container.attrs.key);
      }
    }

    const commands: CommandDef[] = [];
    const cmdKeyToId = new Map<string, string>();
    for (const cmdWrap of getDirectChildren(node, 'Commands')) {
      const cmdNode = resolve(cmdWrap.children[0]);
      if (!cmdNode || cmdNode.localName !== 'WigoCommand') continue;
      const cmdKey = cmdNode.attrs.key;
      const cmdId = cmdKey ? makeSafeId('cmd', cmdKey) : `${id}_cmd_${commands.length + 1}`;
      cmdKeyToId.set(cmdKey, cmdId);
      commands.push({
        id: cmdId,
        label: readString(cmdNode, 'Text') || readString(cmdNode, 'Name') || 'Aktion',
        requiresTargetItem: readBool(cmdNode, 'CmdWith', false),
        enabled: readBool(cmdNode, 'Enabled', true),
      });
    }

    let clickCmdId: string | undefined;
    const clickActions = getEnabledActions(getDirectChild(node, 'ClickAction'));
    if (clickActions.length > 0) {
      clickCmdId = `${id}_cmd_talk`;
      commands.unshift({
        id: clickCmdId,
        label: 'Ansprechen',
        enabled: true,
      });
    }
    charCommandMap.set(key, { clickCmdId, cmdKeyToId });

    characters.push({
      id,
      name,
      description,
      zoneId,
      visible,
      mediaId: resolveMediaId(node, 'Image') || resolveMediaId(node, 'Icon'),
      commands,
    });
  });

  // Helper: does an action subtree move itemKey into Player?
  const movesItemToPlayer = (nodes: XmlNode[], targetItemKey: string): boolean => {
    const walk = (n: XmlNode): boolean => {
      if (n.localName === 'MoveAction') {
        const itemRef = resolve(readWrapperNode(n, 'ItemContent') ? getDirectChild(readWrapperNode(n, 'ItemContent')!, 'Target') : undefined);
        const contRef = resolve(readWrapperNode(n, 'ContainerContent') ? getDirectChild(readWrapperNode(n, 'ContainerContent')!, 'Target') : undefined);
        if (itemRef?.attrs.key === targetItemKey && contRef?.localName === 'WigoPlayer') {
          return true;
        }
      }
      return n.children.some(walk);
    };
    return nodes.some(walk);
  };

  // Extract Items
  const items: GameItem[] = [];
  const itemKeyToId = new Map<string, string>();
  const itemCommandMap = new Map<string, { clickCmdId?: string; cmdKeyToId: Map<string, string> }>();
  const skippedUnlockItemKeys = new Set<string>();
  const itemNodes = Array.from(keyMap.values()).filter((n) => n.localName === 'WigoItem');
  itemNodes.forEach((node, idx) => {
    const key = node.attrs.key;
    if (isUnlockCodeBoilerplate(node)) {
      skippedUnlockItemKeys.add(key);
      warn(
        'Das Standard-Element „Unlock Code“ wurde übersprungen — CacheBuilder erzeugt automatisch einen Abschluss-Code beim Spielende.'
      );
      return;
    }

    const name = readString(node, 'Name') || `Gegenstand ${idx + 1}`;
    const description = readString(node, 'Description');
    const visible = readBool(node, 'Visible', true);
    const id = key ? makeSafeId('item', key) : slugId('item', name, idx);
    itemKeyToId.set(key, id);

    let location: ItemLocation = { type: 'hidden' };
    const loc = readWrapperNode(node, 'ObjectLocation');
    if (loc) {
      const container = readWrapperNode(loc, 'Container');
      if (container?.localName === 'WigoPlayer') {
        location = { type: 'inventory' };
      } else if (container?.localName === 'WigoZone') {
        const zId = zoneKeyToId.get(container.attrs.key);
        if (zId) location = { type: 'zone', zoneId: zId };
      } else if (container?.localName === 'WigoCharacter') {
        const cId = charKeyToId.get(container.attrs.key);
        if (cId) location = { type: 'character', characterId: cId };
      }
    }

    const commands: CommandDef[] = [];
    const cmdKeyToId = new Map<string, string>();
    for (const cmdWrap of getDirectChildren(node, 'Commands')) {
      const cmdNode = resolve(cmdWrap.children[0]);
      if (!cmdNode || cmdNode.localName !== 'WigoCommand') continue;
      const cmdKey = cmdNode.attrs.key;
      const cmdId = cmdKey ? makeSafeId('cmd', cmdKey) : `${id}_cmd_${commands.length + 1}`;
      cmdKeyToId.set(cmdKey, cmdId);
      commands.push({
        id: cmdId,
        label: readString(cmdNode, 'Text') || readString(cmdNode, 'Name') || 'Benutzen',
        requiresTargetItem: readBool(cmdNode, 'CmdWith', false),
        enabled: readBool(cmdNode, 'Enabled', true),
      });
    }

    let clickCmdId: string | undefined;
    const clickActions = getEnabledActions(getDirectChild(node, 'ClickAction'));
    if (clickActions.length > 0) {
      clickCmdId = `${id}_cmd_click`;
      const label = movesItemToPlayer(clickActions, key) ? 'Mitnehmen / Untersuchen' : 'Untersuchen';
      commands.unshift({
        id: clickCmdId,
        label,
        enabled: true,
      });
    }
    itemCommandMap.set(key, { clickCmdId, cmdKeyToId });

    items.push({
      id,
      name,
      description,
      location,
      visible,
      mediaId: resolveMediaId(node, 'Image') || resolveMediaId(node, 'Icon'),
      commands,
    });
  });

  // Extract Inputs
  const inputs: InputDef[] = [];
  const inputKeyToId = new Map<string, string>();
  const inputNodes = Array.from(keyMap.values()).filter((n) => n.localName === 'WigoInput');
  inputNodes.forEach((node, idx) => {
    const key = node.attrs.key;
    const name = readString(node, 'Name') || `Frage ${idx + 1}`;
    const desc = readString(node, 'Description');
    const text = readString(node, 'Text');
    const prompt = desc && text ? `${desc} ${text}` : text || desc || name;
    const rawType = readRawString(node, 'InputType').toLowerCase();
    const choices = getDirectChildren(node, 'Choices')
      .map((c) => cleanText(getInnerText(c)))
      .filter(Boolean);
    const inputType: 'text' | 'choice' =
      rawType.includes('choice') && choices.length > 0 ? 'choice' : 'text';
    const id = key ? makeSafeId('input', key) : slugId('input', name, idx);
    inputKeyToId.set(key, id);

    inputs.push({
      id,
      name,
      prompt,
      inputType,
      choices: inputType === 'choice' ? choices : [],
      caseSensitive: false,
      mediaId: resolveMediaId(node, 'Image') || resolveMediaId(node, 'Icon'),
    });
  });

  // Extract Metadata
  const title = readString(root, 'Name') || 'Importiertes Urwigo-Spiel';
  const description = readString(root, 'Description');
  const author = readString(root, 'Author') || 'Cache-Owner';

  let startLocation: LatLng = { lat: 51.3127, lng: 9.4797 };
  const startLocWrapper = readWrapperNode(root, 'StartingLocation');
  if (startLocWrapper && startLocWrapper.localName === 'WigoCoordinate') {
    const sLat = readNumber(startLocWrapper, 'Latitude', NaN);
    const sLngNode =
      getDirectChild(startLocWrapper, 'Longtitude') ?? getDirectChild(startLocWrapper, 'Longitude');
    const sLng = sLngNode ? Number(getInnerText(sLngNode).trim().replace(',', '.')) : NaN;
    if (Number.isFinite(sLat) && Number.isFinite(sLng) && (Math.abs(sLat) > 0.01 || Math.abs(sLng) > 0.01)) {
      startLocation = { lat: Number(sLat.toFixed(6)), lng: Number(sLng.toFixed(6)) };
    } else if (zones[0]) {
      const c =
        zones[0].shape.type === 'polygon'
          ? getZoneCentroid(zones[0].shape.points)
          : zones[0].shape.center;
      if (c) startLocation = c;
    }
  } else if (zones[0]) {
    const c =
      zones[0].shape.type === 'polygon'
        ? getZoneCentroid(zones[0].shape.points)
        : zones[0].shape.center;
    if (c) startLocation = c;
  }

  // Import custom Lua code into global luaScript with warning
  const userFunctions = readRawString(root, 'UserFunctions');
  const userDirectives = readRawString(root, 'UserDirectives');
  const importedLuaParts: string[] = [];
  if (userDirectives?.trim()) importedLuaParts.push(userDirectives.trim());
  if (userFunctions?.trim()) importedLuaParts.push(userFunctions.trim());
  const luaScript =
    importedLuaParts.length > 0
      ? `-- Importiert aus Urwigo (ggf. Wherigo.* auf cb.* anpassen)\n${importedLuaParts.join('\n\n')}`
      : undefined;
  if (luaScript) {
    warn(
      'Die Datei enthält eigenen Lua-Code (UserFunctions / UserDirectives). Er wurde in den Lua-Tab übernommen — bitte prüfe ggf. Wherigo.*-Aufrufe und passe sie an die cb.*-API an.'
    );
  }

  // Pass 3: Compile EventActions into Rules & Dialogs
  const dialogs: DialogDef[] = [];
  const rules: GameRule[] = [];
  let ruleCounter = 0;
  let dialogCounter = 0;
  let extractedFinalCoords = '';

  const nextRuleId = () => `rule_u_${++ruleCounter}`;
  const nextDialogId = () => `dialog_u_${++dialogCounter}`;

  const extractExpressionText = (exprWrap: XmlNode | undefined): string => {
    const expr = resolve(exprWrap?.children[0]);
    if (!expr) return exprWrap ? cleanText(getInnerText(exprWrap)) : '';
    if (expr.localName === 'ValueExpressionAction') {
      return readString(expr, 'Value');
    }
    if (expr.localName === 'ConcatenateExpressionAction') {
      return getDirectChildren(expr, 'Actions')
        .map((w) => extractExpressionText(w))
        .join('');
    }
    if (expr.localName === 'ObjectPropertyReferenceExpressionAction') {
      const prop = readRawString(expr, 'Property');
      if (prop === 'CompletionCode') {
        return '[Abschluss-Code wird automatisch angezeigt]';
      }
      return '';
    }
    return cleanText(getInnerText(expr));
  };

  const extractExpressionRawValue = (exprWrap: XmlNode | undefined): VariableValue => {
    const expr = resolve(exprWrap?.children[0]);
    if (!expr) return '';
    if (expr.localName === 'ValueExpressionAction') {
      const valWrap = getDirectChild(expr, 'Value');
      const inner = valWrap?.children[0];
      const text = getInnerText(valWrap).trim();
      if (inner?.localName === 'Boolean') return text.toLowerCase() === 'true';
      if (inner?.localName === 'Double' || inner?.localName === 'Int32' || inner?.localName === 'Single') {
        return Number(text.replace(',', '.')) || 0;
      }
      return cleanText(text);
    }
    return extractExpressionText(exprWrap);
  };

  const extractMessageData = (
    act: XmlNode
  ): { text: string; mediaId?: string; button1: string; button2: string; clickActions: XmlNode[] } => {
    let text = '';
    let mediaId: string | undefined;

    if (act.localName === 'MessageBoxAction') {
      text = extractExpressionText(getDirectChild(act, 'Text'));
      mediaId = resolveMediaId(act, 'Media');
    } else if (act.localName === 'DialogAction') {
      const parts: string[] = [];
      for (const entryWrap of getDirectChildren(act, 'Actions')) {
        const entry = getDirectChild(entryWrap, 'DialogEntryAction');
        if (!entry) continue;
        const entryText = extractExpressionText(getDirectChild(entry, 'Text'));
        if (entryText) parts.push(entryText);
        if (!mediaId) mediaId = resolveMediaId(entry, 'Media');
      }
      text = parts.join('\n\n');
    }

    const coordMatch = text.match(GC_COORD_REGEX);
    if (coordMatch && !extractedFinalCoords) {
      extractedFinalCoords = coordMatch[0].trim();
    }

    const button1 = readString(act, 'Button1Text');
    const button2 = readString(act, 'Button2Text');
    const clickActions = getEnabledActions(getDirectChild(act, 'ButtonClickedAction'));

    return { text, mediaId, button1, button2, clickActions };
  };

  const extractTargetFromExpr = (exprWrap: XmlNode | undefined): XmlNode | null => {
    const expr = resolve(exprWrap?.children[0]);
    if (!expr) return null;
    if (expr.localName === 'ObjectExpressionAction' || expr.localName === 'ObjectPropertyReferenceExpressionAction') {
      return readWrapperNode(expr, 'Target');
    }
    return null;
  };

  const compileCompareOperator = (rawOp: string): ComparisonOperator => {
    switch (rawOp.toLowerCase()) {
      case 'equal':
        return '==';
      case 'notequal':
        return '!=';
      case 'greater':
        return '>';
      case 'greaterorequal':
        return '>=';
      case 'less':
        return '<';
      case 'lessorequal':
        return '<=';
      default:
        return '==';
    }
  };

  interface CompiledCondition {
    conditions: ConditionDef[];
    conditionMode: 'all' | 'any';
    inputMatch?: { inputId: string; matchMode: 'equals' | 'notEquals'; expectedAnswer: string };
    buttonChoice?: 'Button1' | 'Button2';
    unsupported?: boolean;
  }

  const compileConditionNode = (condNode: XmlNode | null, inputContextId?: string): CompiledCondition => {
    if (!condNode) return { conditions: [], conditionMode: 'all' };

    if (condNode.localName === 'MessageBoxButtonExpressionAction') {
      const btn = readRawString(condNode, 'Button');
      return {
        conditions: [],
        conditionMode: 'all',
        buttonChoice: btn === 'Button2' ? 'Button2' : 'Button1',
      };
    }

    if (condNode.localName === 'AndExpressionAction') {
      const allConds: ConditionDef[] = [];
      let unsupported = false;
      for (const w of getDirectChildren(condNode, 'Actions')) {
        const sub = compileConditionNode(resolve(w.children[0]), inputContextId);
        allConds.push(...sub.conditions);
        if (sub.unsupported) unsupported = true;
      }
      return { conditions: allConds, conditionMode: 'all', unsupported };
    }

    if (condNode.localName === 'OrExpressionAction') {
      const anyConds: ConditionDef[] = [];
      let unsupported = false;
      for (const w of getDirectChildren(condNode, 'Actions')) {
        const sub = compileConditionNode(resolve(w.children[0]), inputContextId);
        anyConds.push(...sub.conditions);
        if (sub.unsupported) unsupported = true;
      }
      return { conditions: anyConds, conditionMode: 'any', unsupported };
    }

    if (condNode.localName === 'ContainsExpressionAction') {
      const modeRaw = readRawString(condNode, 'Mode').toLowerCase();
      const negated = modeRaw.includes('not');
      const itemNode = extractTargetFromExpr(getDirectChild(condNode, 'ItemContent'));
      const contNode = extractTargetFromExpr(getDirectChild(condNode, 'ContainerContent'));
      if (itemNode?.localName === 'WigoItem' && contNode?.localName === 'WigoPlayer') {
        const itemId = itemKeyToId.get(itemNode.attrs.key);
        if (itemId) {
          return {
            conditions: [{ type: 'hasItem', itemId, negated }],
            conditionMode: 'all',
          };
        }
      }
      if (itemNode?.localName === 'WigoItem' && contNode?.localName === 'WigoZone') {
        // Fallback: if item is in a zone (e.g. pickup check), treat as "not yet in player inventory"
        const itemId = itemKeyToId.get(itemNode.attrs.key);
        if (itemId) {
          return {
            conditions: [{ type: 'hasItem', itemId, negated: !negated }],
            conditionMode: 'all',
          };
        }
      }
      if (itemNode?.localName === 'WigoPlayer' && contNode?.localName === 'WigoZone') {
        const zoneId = zoneKeyToId.get(contNode.attrs.key);
        if (zoneId) {
          return {
            conditions: [{ type: 'inZone', zoneId, negated }],
            conditionMode: 'all',
          };
        }
      }
      return { conditions: [], conditionMode: 'all', unsupported: true };
    }

    if (condNode.localName === 'CompareExpressionAction') {
      const leftExpr = resolve(getDirectChild(condNode, 'LeftContent')?.children[0]);
      const rightVal = extractExpressionRawValue(getDirectChild(condNode, 'RightContent'));
      const op = compileCompareOperator(readRawString(condNode, 'Operator'));

      if (leftExpr?.localName === 'InputAnswerExpressionAction' && inputContextId) {
        return {
          conditions: [],
          conditionMode: 'all',
          inputMatch: {
            inputId: inputContextId,
            matchMode: op === '!=' ? 'notEquals' : 'equals',
            expectedAnswer: String(rightVal),
          },
        };
      }

      if (leftExpr?.localName === 'ObjectPropertyReferenceExpressionAction') {
        const target = readWrapperNode(leftExpr, 'Target');
        const prop = readRawString(leftExpr, 'Property').toLowerCase();
        if (target?.localName === 'WigoTask' && prop === 'complete') {
          const taskId = taskKeyToId.get(target.attrs.key);
          if (taskId) {
            return {
              conditions: [
                {
                  type: 'taskStatus',
                  taskId,
                  status: rightVal === true ? 'completed' : 'active',
                },
              ],
              conditionMode: 'all',
            };
          }
        }
        if (target?.localName === 'WigoTask' && prop === 'active') {
          const taskId = taskKeyToId.get(target.attrs.key);
          if (taskId) {
            return {
              conditions: [
                {
                  type: 'taskStatus',
                  taskId,
                  status: rightVal === true ? 'active' : 'inactive',
                },
              ],
              conditionMode: 'all',
            };
          }
        }
      }

      if (leftExpr?.localName === 'ObjectExpressionAction') {
        const target = readWrapperNode(leftExpr, 'Target');
        if (target?.localName === 'WigoVariable') {
          const varId = varKeyToId.get(target.attrs.key);
          if (varId) {
            return {
              conditions: [{ type: 'variableCompare', variableId: varId, operator: op, value: rightVal }],
              conditionMode: 'all',
            };
          }
        }
      }

      return { conditions: [], conditionMode: 'all', unsupported: true };
    }

    return { conditions: [], conditionMode: 'all', unsupported: true };
  };

  interface EventContext {
    namePrefix: string;
    trigger: TriggerDef;
    conditions: ConditionDef[];
    conditionMode: 'all' | 'any';
    inputContextId?: string;
    fallbackTitle: string;
  }

  const pushRule = (
    name: string,
    trigger: TriggerDef,
    actions: ActionDef[],
    conditions: ConditionDef[] = [],
    conditionMode: 'all' | 'any' = 'all',
    once = false
  ) => {
    if (actions.length === 0) return;
    rules.push({
      id: nextRuleId(),
      name,
      enabled: true,
      once,
      trigger,
      conditionMode,
      conditions,
      actions,
    });
  };

  const compileBranchSequence = (
    actionNodes: XmlNode[],
    ctx: EventContext,
    targetActions: ActionDef[],
    depth = 0,
    activeFunctionKeys: Set<string> = new Set()
  ) => {
    if (depth > 8) {
      warn('Sehr tief verschachtelte Urwigo-Aktionen wurden vereinfacht importiert — bitte im Editor prüfen.');
      return;
    }

    for (const act of actionNodes) {
      switch (act.localName) {
        case 'ShowScreenAction':
          // CacheBuilder navigates automatically
          break;

        case 'SetAction': {
          const leftExpr = resolve(getDirectChild(act, 'LeftContent')?.children[0]);
          const rightVal = extractExpressionRawValue(getDirectChild(act, 'RightContent'));
          if (!leftExpr) break;

          if (leftExpr.localName === 'ObjectPropertyReferenceExpressionAction') {
            const target = readWrapperNode(leftExpr, 'Target');
            const prop = readRawString(leftExpr, 'Property').toLowerCase();
            if (!target) break;

            if (target.localName === 'WigoZone') {
              const zoneId = zoneKeyToId.get(target.attrs.key);
              const zone = zones.find((z) => z.id === zoneId);
              if (zoneId && zone) {
                if (prop === 'active') {
                  const activeVal = Boolean(rightVal);
                  targetActions.push({
                    type: 'setZoneState',
                    zoneId,
                    active: activeVal,
                    visible: activeVal ? zone.showOnMap : false,
                  });
                } else if (prop === 'visible') {
                  targetActions.push({
                    type: 'setZoneState',
                    zoneId,
                    visible: Boolean(rightVal),
                  });
                }
              }
            } else if (target.localName === 'WigoTask') {
              const taskId = taskKeyToId.get(target.attrs.key);
              if (taskId) {
                if (prop === 'complete' && Boolean(rightVal)) {
                  targetActions.push({ type: 'setTaskStatus', taskId, status: 'completed' });
                } else if (prop === 'active') {
                  targetActions.push({
                    type: 'setTaskStatus',
                    taskId,
                    status: Boolean(rightVal) ? 'active' : 'completed',
                  });
                }
              }
            } else if (target.localName === 'WigoItem') {
              const itemId = itemKeyToId.get(target.attrs.key);
              const itemObj = items.find((i) => i.id === itemId);
              if (itemId && itemObj && prop === 'visible') {
                targetActions.push({
                  type: 'moveItem',
                  itemId,
                  location: itemObj.location,
                  visible: Boolean(rightVal),
                });
              }
            } else if (target.localName === 'WigoCharacter') {
              const charId = charKeyToId.get(target.attrs.key);
              const charObj = characters.find((c) => c.id === charId);
              if (charId && charObj && prop === 'visible') {
                targetActions.push({
                  type: 'moveCharacter',
                  characterId: charId,
                  zoneId: charObj.zoneId,
                  visible: Boolean(rightVal),
                });
              }
            } else if (target.localName === 'WigoCartridge' && prop === 'complete' && Boolean(rightVal)) {
              targetActions.push({
                type: 'finishGame',
                title: 'Geschafft!',
                message: `Herzlichen Glückwunsch! Du hast „${title}“ abgeschlossen.`,
                finalCoordinates: extractedFinalCoords || undefined,
              });
            }
          } else if (leftExpr.localName === 'ObjectExpressionAction') {
            const target = readWrapperNode(leftExpr, 'Target');
            if (target?.localName === 'WigoVariable') {
              const varId = varKeyToId.get(target.attrs.key);
              if (varId) {
                targetActions.push({
                  type: 'setVariable',
                  variableId: varId,
                  operation: 'set',
                  value: rightVal,
                });
              }
            }
          }
          break;
        }

        case 'MoveAction': {
          const itemTarget = extractTargetFromExpr(getDirectChild(act, 'ItemContent'));
          const contTarget = extractTargetFromExpr(getDirectChild(act, 'ContainerContent'));
          if (!itemTarget) break;

          if (itemTarget.localName === 'WigoItem') {
            const itemId = itemKeyToId.get(itemTarget.attrs.key);
            if (!itemId) break;
            if (contTarget?.localName === 'WigoPlayer') {
              targetActions.push({ type: 'giveItem', itemId });
            } else if (contTarget?.localName === 'WigoZone') {
              const zoneId = zoneKeyToId.get(contTarget.attrs.key);
              if (zoneId) {
                targetActions.push({
                  type: 'moveItem',
                  itemId,
                  location: { type: 'zone', zoneId },
                  visible: true,
                });
              }
            } else if (contTarget?.localName === 'WigoCharacter') {
              const charId = charKeyToId.get(contTarget.attrs.key);
              if (charId) {
                targetActions.push({
                  type: 'moveItem',
                  itemId,
                  location: { type: 'character', characterId: charId },
                  visible: false,
                });
              }
            } else {
              targetActions.push({
                type: 'moveItem',
                itemId,
                location: { type: 'hidden' },
                visible: false,
              });
            }
          } else if (itemTarget.localName === 'WigoCharacter') {
            const charId = charKeyToId.get(itemTarget.attrs.key);
            if (!charId) break;
            const zoneId =
              contTarget?.localName === 'WigoZone'
                ? zoneKeyToId.get(contTarget.attrs.key)
                : undefined;
            targetActions.push({
              type: 'moveCharacter',
              characterId: charId,
              zoneId,
              visible: Boolean(zoneId),
            });
          }
          break;
        }

        case 'InputAction': {
          const inpTarget = extractTargetFromExpr(getDirectChild(act, 'InputContent'));
          const inputId = inpTarget ? inputKeyToId.get(inpTarget.attrs.key) : undefined;
          if (inputId) {
            targetActions.push({ type: 'showInput', inputId });
          }
          break;
        }

        case 'TimerAction':
        case 'StartTimerAction':
        case 'StopTimerAction':
        case 'TimerStartAction':
        case 'TimerStopAction': {
          const tTarget =
            extractTargetFromExpr(getDirectChild(act, 'TimerContent')) ??
            readWrapperNode(act, 'Timer');
          const timerId = tTarget ? timerKeyToId.get(tTarget.attrs.key) : undefined;
          if (timerId) {
            const cmdRaw = readRawString(act, 'Action').toLowerCase();
            const command: 'start' | 'stop' | 'reset' =
              act.localName === 'StopTimerAction' ||
              act.localName === 'TimerStopAction' ||
              cmdRaw.includes('stop')
                ? 'stop'
                : cmdRaw.includes('reset')
                ? 'reset'
                : 'start';
            targetActions.push({ type: 'controlTimer', timerId, command });
          }
          break;
        }

        case 'FunctionCallAction': {
          const fnTarget = extractTargetFromExpr(getDirectChild(act, 'FunctionContent'));
          const fnKey = fnTarget?.attrs.key;
          if (!fnTarget || fnTarget.localName !== 'WigoFunction' || !fnKey) break;
          if (activeFunctionKeys.has(fnKey)) {
            warn(
              `Rekursiver Funktionsaufruf (${readString(fnTarget, 'Name') || fnKey}) wurde übersprungen.`
            );
            break;
          }
          const fnActions = getEnabledActions(getDirectChild(fnTarget, 'CallAction'));
          if (fnActions.length > 0) {
            const nextKeys = new Set(activeFunctionKeys);
            nextKeys.add(fnKey);
            compileBranchSequence(fnActions, ctx, targetActions, depth + 1, nextKeys);
          }
          break;
        }

        case 'PlayAudioAction':
        case 'PlayMediaAction': {
          const mTarget =
            extractTargetFromExpr(getDirectChild(act, 'MediaContent')) ??
            readWrapperNode(act, 'Media');
          const mediaId = mTarget ? registerMediaNode(mTarget) : undefined;
          if (mediaId) {
            targetActions.push({ type: 'playAudio', mediaId });
          }
          break;
        }

        case 'MessageBoxAction':
        case 'DialogAction': {
          const msg = extractMessageData(act);
          const hasTwoButtons = Boolean(msg.button1 && msg.button2);
          const firstClick = msg.clickActions[0];
          const clickIsButtonSwitch =
            msg.clickActions.length === 1 &&
            firstClick?.localName === 'IfElseAction' &&
            getDirectChildren(firstClick, 'Actions').some((bw) => {
              const br = getDirectChild(bw, 'IfElseBranchAction');
              const cond = br ? resolve(getDirectChild(br, 'Condition')?.children[0]) : null;
              return cond?.localName === 'MessageBoxButtonExpressionAction';
            });

          if (hasTwoButtons && clickIsButtonSwitch && firstClick) {
            const dialogId = nextDialogId();
            const nodeMainId = `${dialogId}_main`;
            const nodeB1Id = `${dialogId}_b1`;
            const nodeB2Id = `${dialogId}_b2`;
            const nodes: DialogNodeDef[] = [
              {
                id: nodeMainId,
                speaker: ctx.fallbackTitle,
                text: msg.text || ctx.fallbackTitle,
                mediaId: msg.mediaId,
                choices: [
                  { id: `${dialogId}_c1`, label: msg.button1, nextNodeId: nodeB1Id },
                  { id: `${dialogId}_c2`, label: msg.button2, nextNodeId: nodeB2Id },
                ],
              },
              {
                id: nodeB1Id,
                speaker: ctx.fallbackTitle,
                text: msg.button1,
                mediaId: msg.mediaId,
                choices: [{ id: `${dialogId}_c1_end`, label: 'Weiter' }],
              },
              {
                id: nodeB2Id,
                speaker: ctx.fallbackTitle,
                text: msg.button2,
                mediaId: msg.mediaId,
                choices: [{ id: `${dialogId}_c2_end`, label: 'Weiter' }],
              },
            ];
            dialogs.push({
              id: dialogId,
              name: ctx.fallbackTitle,
              startNodeId: nodeMainId,
              nodes,
            });
            targetActions.push({ type: 'startDialog', dialogId });

            const branches = getDirectChildren(firstClick, 'Actions')
              .map((bw) => getDirectChild(bw, 'IfElseBranchAction'))
              .filter((b): b is XmlNode => Boolean(b));
            branches.forEach((br, bi) => {
              const cond = resolve(getDirectChild(br, 'Condition')?.children[0]);
              const isBtn2 =
                cond?.localName === 'MessageBoxButtonExpressionAction' &&
                readRawString(cond, 'Button') === 'Button2';
              const targetNodeId = isBtn2 || (bi === 1 && !cond) ? nodeB2Id : nodeB1Id;
              const branchActNodes: XmlNode[] = [];
              for (const baw of getDirectChildren(br, 'Actions')) {
                for (const ba of baw.children) {
                  if (!getDirectChild(ba, 'Enabled') || readBool(ba, 'Enabled', true)) {
                    branchActNodes.push(ba);
                  }
                }
              }
              const followActions: ActionDef[] = [];
              compileBranchSequence(
                branchActNodes,
                {
                  ...ctx,
                  namePrefix: `${ctx.namePrefix} (${isBtn2 ? msg.button2 : msg.button1})`,
                  trigger: { type: 'onDialogEnd', dialogId, lastNodeId: targetNodeId },
                  conditions: [],
                  conditionMode: 'all',
                },
                followActions,
                depth + 1
              );
              if (followActions.length > 0) {
                pushRule(
                  `${ctx.namePrefix} → ${isBtn2 ? msg.button2 : msg.button1}`,
                  { type: 'onDialogEnd', dialogId, lastNodeId: targetNodeId },
                  followActions
                );
              }
            });
            break;
          }

          if (msg.text) {
            targetActions.push({
              type: 'showMessage',
              title: ctx.fallbackTitle,
              text: msg.text,
              mediaId: msg.mediaId,
            });
          }

          if (clickIsButtonSwitch && firstClick) {
            // Single-button message box with Button1 confirmation check: inline Button1 branch
            const firstBranch = getDirectChildren(firstClick, 'Actions')
              .map((bw) => getDirectChild(bw, 'IfElseBranchAction'))
              .find((b): b is XmlNode => Boolean(b));
            if (firstBranch) {
              const branchActNodes: XmlNode[] = [];
              for (const baw of getDirectChildren(firstBranch, 'Actions')) {
                for (const ba of baw.children) {
                  if (!getDirectChild(ba, 'Enabled') || readBool(ba, 'Enabled', true)) {
                    branchActNodes.push(ba);
                  }
                }
              }
              compileBranchSequence(branchActNodes, ctx, targetActions, depth + 1);
            }
          } else if (msg.clickActions.length > 0) {
            compileBranchSequence(msg.clickActions, ctx, targetActions, depth + 1);
          }
          break;
        }

        case 'IfElseAction': {
          const branches = getDirectChildren(act, 'Actions')
            .map((bw) => getDirectChild(bw, 'IfElseBranchAction'))
            .filter((b): b is XmlNode => Boolean(b));

          const hasInputBranches = branches.some((br) => {
            const cond = compileConditionNode(
              resolve(getDirectChild(br, 'Condition')?.children[0]),
              ctx.inputContextId
            );
            return Boolean(cond.inputMatch);
          });

          if (hasInputBranches && ctx.inputContextId) {
            const matchedAnswers: string[] = [];
            branches.forEach((br) => {
              const rawCond = resolve(getDirectChild(br, 'Condition')?.children[0]);
              const cond = compileConditionNode(rawCond, ctx.inputContextId);
              const branchActNodes: XmlNode[] = [];
              for (const baw of getDirectChildren(br, 'Actions')) {
                for (const ba of baw.children) {
                  if (!getDirectChild(ba, 'Enabled') || readBool(ba, 'Enabled', true)) {
                    branchActNodes.push(ba);
                  }
                }
              }
              if (cond.inputMatch) {
                matchedAnswers.push(cond.inputMatch.expectedAnswer);
                const brActions: ActionDef[] = [];
                compileBranchSequence(
                  branchActNodes,
                  { ...ctx, namePrefix: `${ctx.namePrefix} (${cond.inputMatch.expectedAnswer})` },
                  brActions,
                  depth + 1
                );
                pushRule(
                  `${ctx.namePrefix} — ${cond.inputMatch.expectedAnswer}`,
                  {
                    type: 'onInputAnswer',
                    inputId: cond.inputMatch.inputId,
                    matchMode: cond.inputMatch.matchMode,
                    expectedAnswer: cond.inputMatch.expectedAnswer,
                  },
                  brActions,
                  ctx.conditions,
                  ctx.conditionMode,
                  cond.inputMatch.matchMode === 'equals'
                );
              } else {
                const brActions: ActionDef[] = [];
                compileBranchSequence(
                  branchActNodes,
                  { ...ctx, namePrefix: `${ctx.namePrefix} (Sonst)` },
                  brActions,
                  depth + 1
                );
                const trigger: TriggerDef =
                  matchedAnswers.length === 1
                    ? {
                        type: 'onInputAnswer',
                        inputId: ctx.inputContextId!,
                        matchMode: 'notEquals',
                        expectedAnswer: matchedAnswers[0],
                      }
                    : {
                        type: 'onInputAnswer',
                        inputId: ctx.inputContextId!,
                        matchMode: 'any',
                      };
                pushRule(
                  `${ctx.namePrefix} — Falsch / Sonst`,
                  trigger,
                  brActions,
                  ctx.conditions,
                  ctx.conditionMode
                );
              }
            });
            break;
          }

          // General conditional branches (Contains, Compare, And, Or)
          branches.forEach((br, bi) => {
            const rawCond = resolve(getDirectChild(br, 'Condition')?.children[0]);
            const compiledCond = compileConditionNode(rawCond, ctx.inputContextId);
            if (compiledCond.unsupported) {
              warn(
                'Mindestens eine komplexe Bedingung im Urwigo-Projekt konnte nur vereinfacht übernommen werden — bitte im Editor prüfen.'
              );
            }
            const branchActNodes: XmlNode[] = [];
            for (const baw of getDirectChildren(br, 'Actions')) {
              for (const ba of baw.children) {
                if (!getDirectChild(ba, 'Enabled') || readBool(ba, 'Enabled', true)) {
                  branchActNodes.push(ba);
                }
              }
            }
            if (branchActNodes.length === 0) return;

            let nextConds: ConditionDef[] = [...ctx.conditions, ...compiledCond.conditions];
            if (!rawCond && bi === 1) {
              // Invert simple single/multi conditions (hasItem / inZone) from first branch for the else branch
              const firstRaw = resolve(getDirectChild(branches[0], 'Condition')?.children[0]);
              const firstCompiled = compileConditionNode(firstRaw, ctx.inputContextId);
              const isInvertible = (c: ConditionDef): c is Extract<ConditionDef, { type: 'hasItem' | 'inZone' }> =>
                c.type === 'hasItem' || c.type === 'inZone';

              if (firstCompiled.conditions.length === 1 && isInvertible(firstCompiled.conditions[0])) {
                const fc = firstCompiled.conditions[0];
                nextConds = [...ctx.conditions, { ...fc, negated: !fc.negated }];
              } else if (
                firstCompiled.conditions.length > 1 &&
                firstCompiled.conditions.every(isInvertible)
              ) {
                const inverted: ConditionDef[] = firstCompiled.conditions.map((c) => ({
                  ...c,
                  negated: !c.negated,
                }));
                const flippedMode: 'all' | 'any' =
                  firstCompiled.conditionMode === 'any' ? 'all' : 'any';
                const brActions: ActionDef[] = [];
                compileBranchSequence(
                  branchActNodes,
                  ctx,
                  brActions,
                  depth + 1,
                  activeFunctionKeys
                );
                pushRule(
                  `${ctx.namePrefix} (Sonst)`,
                  ctx.trigger,
                  brActions,
                  inverted,
                  flippedMode
                );
                return;
              }
            }

            const brActions: ActionDef[] = [];
            compileBranchSequence(
              branchActNodes,
              {
                ...ctx,
                conditions: nextConds,
                conditionMode:
                  compiledCond.conditions.length > 0 ? compiledCond.conditionMode : ctx.conditionMode,
              },
              brActions,
              depth + 1,
              activeFunctionKeys
            );
            pushRule(
              `${ctx.namePrefix} ${bi === 0 ? '' : '(Sonst)'}`.trim(),
              ctx.trigger,
              brActions,
              nextConds,
              compiledCond.conditions.length > 0 ? compiledCond.conditionMode : ctx.conditionMode
            );
          });
          break;
        }

        case 'LuaCodeAction': {
          const luaCode =
            readRawString(act, 'Code') ||
            readRawString(act, 'LuaCode') ||
            cleanText(getInnerText(act));
          if (luaCode?.trim()) {
            targetActions.push({ type: 'runLua', label: 'Urwigo Lua', code: luaCode.trim() });
            warn(
              'Eigener Lua-Code in Aktionen (LuaCodeAction) wurde als Lua-Aktion übernommen — bitte prüfe ggf. Wherigo.*-Aufrufe und passe sie an cb.* an.'
            );
          } else {
            warn(
              'Eigener Lua-Code in Aktionen (LuaCodeAction) war leer und wurde übersprungen.'
            );
          }
          break;
        }

        default:
          warn(
            `Nicht direkt unterstützte Urwigo-Aktion „${act.localName}“ wurde übersprungen.`
          );
          break;
      }
    }
  };

  const compileEvent = (
    eventWrapper: XmlNode | undefined,
    name: string,
    trigger: TriggerDef,
    fallbackTitle: string,
    inputContextId?: string,
    once = false
  ): ActionDef[] => {
    const actNodes = getEnabledActions(eventWrapper);
    if (actNodes.length === 0) return [];
    const out: ActionDef[] = [];
    compileBranchSequence(
      actNodes,
      {
        namePrefix: name,
        trigger,
        conditions: [],
        conditionMode: 'all',
        inputContextId,
        fallbackTitle,
      },
      out
    );
    pushRule(name, trigger, out, [], 'all', once);
    return out;
  };

  // Cartridge StartAction
  const startActions = compileEvent(
    getDirectChild(root, 'StartAction'),
    'Spielstart',
    { type: 'onGameStart' },
    title,
    undefined,
    true
  );
  if (startActions.length === 0) {
    pushRule(
      'Spielstart Begrüßung',
      { type: 'onGameStart' },
      [
        {
          type: 'showMessage',
          title,
          text: description || `Willkommen bei „${title}“!`,
          mediaId: cartridgeIconMediaId,
        },
      ],
      [],
      'all',
      true
    );
  }

  // Zones Enter / Exit
  for (const node of zoneNodes) {
    const zoneId = zoneKeyToId.get(node.attrs.key);
    if (!zoneId) continue;
    const zone = zones.find((z) => z.id === zoneId)!;
    compileEvent(
      getDirectChild(node, 'EnterAction'),
      `Zone betreten: ${zone.name}`,
      { type: 'onZoneEnter', zoneId },
      zone.name
    );
    compileEvent(
      getDirectChild(node, 'ExitAction'),
      `Zone verlassen: ${zone.name}`,
      { type: 'onZoneExit', zoneId },
      zone.name
    );
  }

  // Items ClickAction & Command actions
  for (const node of itemNodes) {
    const key = node.attrs.key;
    if (skippedUnlockItemKeys.has(key)) continue;
    const itemId = itemKeyToId.get(key);
    if (!itemId) continue;
    const itemObj = items.find((i) => i.id === itemId)!;
    const map = itemCommandMap.get(key);
    if (map?.clickCmdId) {
      compileEvent(
        getDirectChild(node, 'ClickAction'),
        `${itemObj.name} anklicken`,
        { type: 'onCommand', entityId: itemId, commandId: map.clickCmdId },
        itemObj.name
      );
    }
    for (const cmdWrap of getDirectChildren(node, 'Commands')) {
      const cmdNode = resolve(cmdWrap.children[0]);
      if (!cmdNode) continue;
      const cmdId = map?.cmdKeyToId.get(cmdNode.attrs.key);
      if (!cmdId) continue;
      const cmdLabel = readString(cmdNode, 'Text') || 'Aktion';
      compileEvent(
        getDirectChild(cmdNode, 'Action') ?? getDirectChild(cmdNode, 'ClickAction'),
        `${itemObj.name}: ${cmdLabel}`,
        { type: 'onCommand', entityId: itemId, commandId: cmdId },
        itemObj.name
      );
    }
  }

  // Characters ClickAction & Command actions
  for (const node of charNodes) {
    const key = node.attrs.key;
    const charId = charKeyToId.get(key);
    if (!charId) continue;
    const charObj = characters.find((c) => c.id === charId)!;
    const map = charCommandMap.get(key);
    if (map?.clickCmdId) {
      compileEvent(
        getDirectChild(node, 'ClickAction'),
        `${charObj.name} ansprechen`,
        { type: 'onCommand', entityId: charId, commandId: map.clickCmdId },
        charObj.name
      );
    }
    for (const cmdWrap of getDirectChildren(node, 'Commands')) {
      const cmdNode = resolve(cmdWrap.children[0]);
      if (!cmdNode) continue;
      const cmdId = map?.cmdKeyToId.get(cmdNode.attrs.key);
      if (!cmdId) continue;
      const cmdLabel = readString(cmdNode, 'Text') || 'Aktion';
      compileEvent(
        getDirectChild(cmdNode, 'Action') ?? getDirectChild(cmdNode, 'ClickAction'),
        `${charObj.name}: ${cmdLabel}`,
        { type: 'onCommand', entityId: charId, commandId: cmdId },
        charObj.name
      );
    }
  }

  // Inputs GetInputAction
  for (const node of inputNodes) {
    const inputId = inputKeyToId.get(node.attrs.key);
    if (!inputId) continue;
    const inputObj = inputs.find((i) => i.id === inputId)!;
    compileEvent(
      getDirectChild(node, 'GetInputAction'),
      `Antwort: ${inputObj.name}`,
      { type: 'onInputAnswer', inputId, matchMode: 'any' },
      inputObj.name,
      inputId
    );
  }

  // Timers ElapseAction / TickAction
  for (const node of timerNodes) {
    const timerId = timerKeyToId.get(node.attrs.key);
    if (!timerId) continue;
    const timerObj = timers.find((t) => t.id === timerId)!;
    compileEvent(
      getDirectChild(node, 'ElapseAction') ?? getDirectChild(node, 'TickAction'),
      `Timer abgelaufen: ${timerObj.name}`,
      { type: 'onTimerExpire', timerId },
      timerObj.name
    );
  }

  // Fill final coordinates fallback if finishGame rule exists without coordinates
  let defaultFinalCoordinates = extractedFinalCoords;
  if (!defaultFinalCoordinates) {
    const finalZone = zones.find((z) => /final|ziel|versteck/i.test(z.name));
    if (finalZone) {
      const c =
        finalZone.shape.type === 'polygon'
          ? getZoneCentroid(finalZone.shape.points)
          : finalZone.shape.center;
      if (c) defaultFinalCoordinates = formatGcCoords(c.lat, c.lng);
    }
  }
  for (const r of rules) {
    for (const act of r.actions) {
      if (act.type === 'finishGame' && !act.finalCoordinates && defaultFinalCoordinates) {
        act.finalCoordinates = defaultFinalCoordinates;
      }
    }
  }

  if (sanitizedCount > 0) {
    warn(
      `Geschützte Markennamen in Texten wurden automatisch ${sanitizedCount}× neutralisiert (z. B. durch „GPS-Abenteuer“ bzw. „Abschluss-Code“).`
    );
  }

  // Ensure valid placeholder mediaIds
  const validMediaIds = new Set(mediaRefs.map((m) => m.placeholderId));
  const cleanMediaId = (id?: string) => (id && validMediaIds.has(id) ? id : undefined);

  for (const z of zones) z.mediaId = cleanMediaId(z.mediaId);
  for (const i of items) i.mediaId = cleanMediaId(i.mediaId);
  for (const c of characters) c.mediaId = cleanMediaId(c.mediaId);
  for (const inp of inputs) inp.mediaId = cleanMediaId(inp.mediaId);
  for (const d of dialogs) {
    for (const n of d.nodes) n.mediaId = cleanMediaId(n.mediaId);
  }
  for (const r of rules) {
    for (const act of r.actions) {
      if (act.type === 'showMessage') act.mediaId = cleanMediaId(act.mediaId);
      if (act.type === 'playAudio' && !validMediaIds.has(act.mediaId)) {
        act.mediaId = '';
      }
    }
    r.actions = r.actions.filter((a) => a.type !== 'playAudio' || Boolean(a.mediaId));
  }

  const now = new Date().toISOString();
  const stamp = Date.now().toString(36).slice(-5);
  const slugBase = slugifyTitle(title);

  const game: GameDefinition = {
    id: `game_${stamp}_${Math.random().toString(36).slice(2, 6)}`,
    slug: `${slugBase}-${stamp}`,
    status: 'draft',
    schemaVersion: SCHEMA_VERSION,
    meta: {
      title,
      description,
      author,
      difficulty: 2,
      terrain: 2,
      startLocation,
      playAnywhere: false,
      completionCodeEnabled: true,
      allowPlayerSimulation: false,
      allowSaveTransfer: true,
      defaultFinalCoordinates,
      defaultFinishMessage: `Herzlichen Glückwunsch! Du hast „${title}“ abgeschlossen.`,
      createdAt: now,
      updatedAt: now,
    },
    zones,
    items,
    characters,
    tasks,
    inputs,
    dialogs,
    minigames: [],
    qrCodes: [],
    timers,
    variables,
    media: [],
    rules,
    ...(luaScript ? { luaScript } : {}),
  };

  return {
    game,
    mediaRefs,
    report: {
      title,
      zonesCount: zones.length,
      itemsCount: items.length,
      charactersCount: characters.length,
      tasksCount: tasks.length,
      inputsCount: inputs.length,
      dialogsCount: dialogs.length,
      timersCount: timers.length,
      variablesCount: variables.length,
      rulesCount: rules.length,
      mediaReferencedCount: mediaRefs.length,
      mediaImportedCount: 0,
      missingMedia: [],
      warnings,
    },
  };
}
