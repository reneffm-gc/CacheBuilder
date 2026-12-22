import type { RuntimeState } from '../engine/runtime';
import { slugifyTitle, type GameDefinition } from '../engine/schema';

export type SaveTransferErrorCode = 'invalid_format' | 'checksum_mismatch' | 'wrong_game';

export type DecodeSaveResult =
  | { ok: true; state: RuntimeState; exportedAt?: string }
  | { ok: false; error: SaveTransferErrorCode };

interface CompactSavePayload {
  v: 1;
  g: string;
  st: RuntimeState['status'];
  at: string;
  zs: RuntimeState['zoneStates'];
  iz: RuntimeState['insideZoneIds'];
  vz: RuntimeState['visitedZoneIds'];
  ts: RuntimeState['taskStates'];
  is: RuntimeState['itemStates'];
  cs: RuntimeState['characterStates'];
  tm: RuntimeState['timerStates'];
  vs: RuntimeState['variables'];
  iv: RuntimeState['inventoryItemIds'];
  sq: RuntimeState['scannedQrIds'];
  la: RuntimeState['lastInputAnswers'];
  fr: RuntimeState['firedOnceRuleIds'];
  pm: RuntimeState['pendingMinigameQueue'];
  sm: RuntimeState['solvedMinigameIds'];
  pi: RuntimeState['pendingInputQueue'];
  ad: RuntimeState['activeDialog'];
  nt: RuntimeState['notes'];
  pa: RuntimeState['playAnywhereAnchor'];
  fi: RuntimeState['finishInfo'];
}

interface BackupFileEnvelope {
  format: 'cachebuilder-backup';
  version: 1;
  gameId: string;
  gameTitle: string;
  exportedAt: string;
  token: string;
}

function fnv1aChecksum(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return ((hash >>> 0) % 1679616).toString(36).padStart(4, '0');
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function compressRaw(bytes: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const stream = new CompressionStream('deflate-raw');
    const writer = stream.writable.getWriter();
    await writer.write(bytes as BufferSource);
    await writer.close();
    const buffer = await new Response(stream.readable).arrayBuffer();
    return new Uint8Array(buffer);
  } catch {
    return null;
  }
}

async function decompressRaw(bytes: Uint8Array): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const stream = new DecompressionStream('deflate-raw');
    const writer = stream.writable.getWriter();
    await writer.write(bytes as BufferSource);
    await writer.close();
    const buffer = await new Response(stream.readable).arrayBuffer();
    return new Uint8Array(buffer);
  } catch {
    return null;
  }
}

function toCompactPayload(state: RuntimeState): CompactSavePayload {
  return {
    v: 1,
    g: state.gameId,
    st: state.status,
    at: state.startedAt,
    zs: state.zoneStates,
    iz: state.insideZoneIds,
    vz: state.visitedZoneIds,
    ts: state.taskStates,
    is: state.itemStates,
    cs: state.characterStates,
    tm: state.timerStates,
    vs: state.variables,
    iv: state.inventoryItemIds,
    sq: state.scannedQrIds,
    la: state.lastInputAnswers,
    fr: state.firedOnceRuleIds,
    pm: state.pendingMinigameQueue,
    sm: state.solvedMinigameIds,
    pi: state.pendingInputQueue,
    ad: state.activeDialog ?? null,
    nt: state.notes ?? [],
    pa: state.playAnywhereAnchor ?? null,
    fi: state.finishInfo,
  };
}

function fromCompactPayload(payload: CompactSavePayload): RuntimeState {
  return {
    gameId: payload.g,
    status: payload.st,
    startedAt: payload.at,
    playerPosition: null,
    zoneStates: payload.zs,
    insideZoneIds: Array.isArray(payload.iz) ? payload.iz : [],
    visitedZoneIds: Array.isArray(payload.vz) ? payload.vz : [],
    taskStates: payload.ts,
    itemStates: payload.is,
    characterStates: payload.cs,
    timerStates: payload.tm,
    variables: payload.vs ?? {},
    inventoryItemIds: Array.isArray(payload.iv) ? payload.iv : [],
    scannedQrIds: Array.isArray(payload.sq) ? payload.sq : [],
    lastInputAnswers: payload.la ?? {},
    firedOnceRuleIds: Array.isArray(payload.fr) ? payload.fr : [],
    messageQueue: [],
    pendingInputQueue: Array.isArray(payload.pi) ? payload.pi : [],
    pendingMinigameQueue: Array.isArray(payload.pm) ? payload.pm : [],
    solvedMinigameIds: Array.isArray(payload.sm) ? payload.sm : [],
    activeDialog: payload.ad ?? null,
    notes: Array.isArray(payload.nt) ? payload.nt : [],
    playAnywhereAnchor: payload.pa ?? null,
    simulatedNowIso: null,
    audioQueue: [],
    eventLog: [],
    finishInfo: payload.fi,
  };
}

export async function encodeSaveState(state: RuntimeState): Promise<string> {
  const json = JSON.stringify(toCompactPayload(state));
  const utf8 = new TextEncoder().encode(json);
  const compressed = await compressRaw(utf8);
  const prefix = compressed ? 'CBS1' : 'CBS0';
  const body = bytesToBase64Url(compressed ?? utf8);
  const checksum = fnv1aChecksum(`${prefix}-${body}`);
  return `${prefix}-${body}-${checksum}`;
}

export function extractSaveTokenFromHash(hash: string): string | null {
  if (!hash) return null;
  const trimmed = hash.startsWith('#') ? hash.slice(1) : hash;
  const params = new URLSearchParams(trimmed);
  const token = params.get('save');
  if (token && token.trim()) {
    return token.trim();
  }
  const direct = trimmed.match(/(?:^|&)save=([^&]+)/);
  if (direct?.[1]) {
    try {
      return decodeURIComponent(direct[1]).trim();
    } catch {
      return direct[1].trim();
    }
  }
  return null;
}

export async function decodeSaveState(
  rawInput: string,
  expectedGameId: string
): Promise<DecodeSaveResult> {
  let token = rawInput.trim();
  if (!token) {
    return { ok: false, error: 'invalid_format' };
  }

  // Falls eine komplette URL oder ein #save=-Fragment eingefügt wurde
  const hashIdx = token.indexOf('#save=');
  if (hashIdx >= 0) {
    const extracted = extractSaveTokenFromHash(token.slice(hashIdx));
    if (extracted) token = extracted;
  }

  const parts = token.split('-');
  if (parts.length < 3) {
    return { ok: false, error: 'invalid_format' };
  }

  const prefix = parts[0];
  const checksum = parts[parts.length - 1];
  const body = parts.slice(1, -1).join('-');

  if ((prefix !== 'CBS1' && prefix !== 'CBS0') || !body || checksum.length !== 4) {
    return { ok: false, error: 'invalid_format' };
  }

  const expectedChecksum = fnv1aChecksum(`${prefix}-${body}`);
  if (checksum !== expectedChecksum) {
    return { ok: false, error: 'checksum_mismatch' };
  }

  let jsonBytes: Uint8Array | null = null;
  try {
    const rawBytes = base64UrlToBytes(body);
    jsonBytes = prefix === 'CBS1' ? await decompressRaw(rawBytes) : rawBytes;
  } catch {
    return { ok: false, error: 'invalid_format' };
  }

  if (!jsonBytes) {
    return { ok: false, error: 'invalid_format' };
  }

  let parsed: Partial<CompactSavePayload>;
  try {
    parsed = JSON.parse(new TextDecoder('utf-8').decode(jsonBytes)) as Partial<CompactSavePayload>;
  } catch {
    return { ok: false, error: 'invalid_format' };
  }

  if (
    !parsed ||
    parsed.v !== 1 ||
    typeof parsed.g !== 'string' ||
    !parsed.zs ||
    !parsed.ts ||
    !parsed.is ||
    !parsed.cs ||
    !parsed.tm
  ) {
    return { ok: false, error: 'invalid_format' };
  }

  if (parsed.g !== expectedGameId) {
    return { ok: false, error: 'wrong_game' };
  }

  return {
    ok: true,
    state: fromCompactPayload(parsed as CompactSavePayload),
  };
}

export function buildBackupFilename(gameTitle: string, date = new Date()): string {
  const slug = slugifyTitle(gameTitle).slice(0, 40) || 'spielstand';
  const pad = (n: number) => String(n).padStart(2, '0');
  const datePart = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const timePart = `${pad(date.getHours())}-${pad(date.getMinutes())}`;
  return `${slug}_${datePart}_${timePart}.cbb`;
}

export async function createBackupFileContent(
  game: GameDefinition,
  state: RuntimeState,
  exportedAt = new Date().toISOString()
): Promise<string> {
  const token = await encodeSaveState(state);
  const envelope: BackupFileEnvelope = {
    format: 'cachebuilder-backup',
    version: 1,
    gameId: game.id,
    gameTitle: game.meta.title,
    exportedAt,
    token,
  };
  return JSON.stringify(envelope, null, 2);
}

export async function parseBackupFileText(
  text: string,
  expectedGameId: string
): Promise<DecodeSaveResult> {
  const trimmed = text.trim();
  if (!trimmed) {
    return { ok: false, error: 'invalid_format' };
  }

  if (trimmed.startsWith('{')) {
    let parsed: Partial<BackupFileEnvelope>;
    try {
      parsed = JSON.parse(trimmed) as Partial<BackupFileEnvelope>;
    } catch {
      return { ok: false, error: 'invalid_format' };
    }

    if (
      parsed.format !== 'cachebuilder-backup' ||
      parsed.version !== 1 ||
      typeof parsed.token !== 'string'
    ) {
      return { ok: false, error: 'invalid_format' };
    }

    if (parsed.gameId && parsed.gameId !== expectedGameId) {
      return { ok: false, error: 'wrong_game' };
    }

    const decoded = await decodeSaveState(parsed.token, expectedGameId);
    if (!decoded.ok) return decoded;
    return {
      ok: true,
      state: decoded.state,
      exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : undefined,
    };
  }

  return decodeSaveState(trimmed, expectedGameId);
}
