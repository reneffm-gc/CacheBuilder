import type { GameDefinition, LatLng } from '../engine/schema';

export const OFFLINE_GAMES_STORAGE_KEY = 'cachebuilder:offline:games:v1';
export const SHELL_CACHE_NAME = 'cb-shell-v1';
export const MEDIA_CACHE_NAME = 'cb-game-media-v1';
export const TILE_CACHE_NAME = 'cb-map-tiles-v1';
const SPA_SHELL_KEY = '/__cb_spa_shell__';

export interface OfflineGameRecord {
  game: GameDefinition;
  savedAt: string;
  mediaCount: number;
  tileCount: number;
  mediaUrls: string[];
  tileUrls: string[];
}

export interface OfflineDownloadProgress {
  phase: 'shell' | 'media' | 'tiles';
  done: number;
  total: number;
}

export function latLngToTile(lat: number, lng: number, zoom: number): { x: number; y: number } {
  const clampedLat = Math.max(-85.0511, Math.min(85.0511, lat));
  const n = 2 ** zoom;
  const x = Math.floor(((lng + 180) / 360) * n);
  const latRad = (clampedLat * Math.PI) / 180;
  const y = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n
  );
  const maxIdx = n - 1;
  return {
    x: Math.max(0, Math.min(maxIdx, x)),
    y: Math.max(0, Math.min(maxIdx, y)),
  };
}

export function computeGameTileUrls(
  game: GameDefinition,
  options?: {
    anchor?: LatLng | null;
    zooms?: number[];
    maxTiles?: number;
    padMeters?: number;
  }
): string[] {
  const zooms = options?.zooms ?? [15, 16, 14, 17];
  const maxTiles = options?.maxTiles ?? 160;
  const padMeters = options?.padMeters ?? 350;

  const points: LatLng[] = [];
  const start = options?.anchor ?? game.meta.startLocation;
  if (start && Number.isFinite(start.lat) && Number.isFinite(start.lng)) {
    points.push(start);
  }

  for (const zone of game.zones) {
    if (zone.shape.type === 'circle') {
      const { center, radiusMeters } = zone.shape;
      const latDelta = radiusMeters / 111320;
      const cosLat = Math.max(0.1, Math.cos((center.lat * Math.PI) / 180));
      const lngDelta = radiusMeters / (111320 * cosLat);
      points.push(
        { lat: center.lat + latDelta, lng: center.lng + lngDelta },
        { lat: center.lat - latDelta, lng: center.lng - lngDelta }
      );
    } else if (zone.shape.type === 'polygon') {
      for (const p of zone.shape.points) {
        points.push(p);
      }
    }
  }

  if (points.length === 0) return [];

  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const p of points) {
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
    if (p.lng < minLng) minLng = p.lng;
    if (p.lng > maxLng) maxLng = p.lng;
  }

  const centerLat = (minLat + maxLat) / 2;
  const padLat = padMeters / 111320;
  const padLng = padMeters / (111320 * Math.max(0.1, Math.cos((centerLat * Math.PI) / 180)));
  minLat -= padLat;
  maxLat += padLat;
  minLng -= padLng;
  maxLng += padLng;

  const seen = new Set<string>();
  const urls: string[] = [];

  for (const zoom of zooms) {
    const nw = latLngToTile(maxLat, minLng, zoom);
    const se = latLngToTile(minLat, maxLng, zoom);
    for (let x = nw.x; x <= se.x; x++) {
      for (let y = nw.y; y <= se.y; y++) {
        if (urls.length >= maxTiles) return urls;
        const url = `https://tile.openstreetmap.org/${zoom}/${x}/${y}.png`;
        if (!seen.has(url)) {
          seen.add(url);
          urls.push(url);
        }
      }
    }
  }

  return urls;
}

function readOfflineMap(): Record<string, OfflineGameRecord> {
  try {
    const raw = localStorage.getItem(OFFLINE_GAMES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, OfflineGameRecord>)
      : {};
  } catch {
    return {};
  }
}

function writeOfflineMap(map: Record<string, OfflineGameRecord>): void {
  try {
    if (Object.keys(map).length === 0) {
      localStorage.removeItem(OFFLINE_GAMES_STORAGE_KEY);
    } else {
      localStorage.setItem(OFFLINE_GAMES_STORAGE_KEY, JSON.stringify(map));
    }
  } catch {
    // Speicherlimit ggf. erreicht
  }
}

export function getOfflineGame(idOrSlug: string): OfflineGameRecord | null {
  const map = readOfflineMap();
  if (map[idOrSlug]) return map[idOrSlug];
  for (const record of Object.values(map)) {
    if (record.game.id === idOrSlug || record.game.slug === idOrSlug) {
      return record;
    }
  }
  return null;
}

export function isGameSavedOffline(idOrSlug: string): boolean {
  return getOfflineGame(idOrSlug) !== null;
}

export function updateCachedOfflineGameJson(game: GameDefinition): void {
  const map = readOfflineMap();
  const existing = map[game.id];
  if (!existing) return;
  map[game.id] = {
    ...existing,
    game,
  };
  writeOfflineMap(map);
}

async function fetchIntoCache(cache: Cache, url: string, allowNoCors: boolean): Promise<boolean> {
  try {
    const res = await fetch(url, { mode: 'cors' });
    if (res.ok) {
      await cache.put(url, res.clone());
      return true;
    }
  } catch {
    if (!allowNoCors) return false;
  }

  if (allowNoCors) {
    try {
      const opaque = await fetch(url, { mode: 'no-cors' });
      if (opaque.type === 'opaque' || opaque.ok) {
        await cache.put(url, opaque.clone());
        return true;
      }
    } catch {
      return false;
    }
  }

  return false;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export async function downloadGameForOffline(
  game: GameDefinition,
  options?: {
    anchor?: LatLng | null;
    onProgress?: (progress: OfflineDownloadProgress) => void;
  }
): Promise<OfflineGameRecord> {
  const hasCaches = typeof caches !== 'undefined';

  // 1. App-Hülle (SPA-HTML) wärmen
  options?.onProgress?.({ phase: 'shell', done: 0, total: 1 });
  if (hasCaches && typeof window !== 'undefined') {
    try {
      const shellCache = await caches.open(SHELL_CACHE_NAME);
      const res = await fetch(window.location.href);
      if (res.ok) {
        await shellCache.put(window.location.href, res.clone());
        await shellCache.put(SPA_SHELL_KEY, res.clone());
      }
    } catch {
      // Service Worker ggf. schon gefüllt
    }
  }
  options?.onProgress?.({ phase: 'shell', done: 1, total: 1 });

  // 2. Spiel-Medien (Bilder & Audio, keine data:-URLs)
  const mediaUrls = Array.from(
    new Set(
      game.media
        .map((m) => m.url)
        .filter((u) => typeof u === 'string' && u.length > 0 && !u.startsWith('data:'))
    )
  );
  let mediaCount = 0;
  if (mediaUrls.length > 0 && hasCaches) {
    const mediaCache = await caches.open(MEDIA_CACHE_NAME);
    for (let i = 0; i < mediaUrls.length; i++) {
      const ok = await fetchIntoCache(mediaCache, mediaUrls[i], false);
      if (ok) mediaCount += 1;
      options?.onProgress?.({ phase: 'media', done: i + 1, total: mediaUrls.length });
    }
  } else {
    options?.onProgress?.({ phase: 'media', done: mediaUrls.length, total: mediaUrls.length });
  }

  // 3. OpenStreetMap-Kartenkacheln schonend in 3er-Paketen laden
  const tileUrls = computeGameTileUrls(game, { anchor: options?.anchor });
  let tileCount = 0;
  if (tileUrls.length > 0 && hasCaches) {
    const tileCache = await caches.open(TILE_CACHE_NAME);
    const batchSize = 3;
    let done = 0;
    for (let i = 0; i < tileUrls.length; i += batchSize) {
      const batch = tileUrls.slice(i, i + batchSize);
      const results = await Promise.all(
        batch.map(async (url) => {
          const existing = await tileCache.match(url);
          if (existing) return true;
          return fetchIntoCache(tileCache, url, true);
        })
      );
      tileCount += results.filter(Boolean).length;
      done += batch.length;
      options?.onProgress?.({ phase: 'tiles', done, total: tileUrls.length });
      if (i + batchSize < tileUrls.length) {
        await sleep(50);
      }
    }
  } else {
    options?.onProgress?.({ phase: 'tiles', done: tileUrls.length, total: tileUrls.length });
  }

  const record: OfflineGameRecord = {
    game,
    savedAt: new Date().toISOString(),
    mediaCount,
    tileCount,
    mediaUrls,
    tileUrls,
  };

  const map = readOfflineMap();
  map[game.id] = record;
  writeOfflineMap(map);

  return record;
}

export async function removeOfflineGame(gameId: string): Promise<void> {
  const map = readOfflineMap();
  const target = map[gameId];
  if (!target) return;

  delete map[gameId];
  writeOfflineMap(map);

  if (typeof caches === 'undefined') return;

  const stillUsedMedia = new Set<string>();
  const stillUsedTiles = new Set<string>();
  for (const other of Object.values(map)) {
    other.mediaUrls.forEach((u) => stillUsedMedia.add(u));
    other.tileUrls.forEach((u) => stillUsedTiles.add(u));
  }

  try {
    const mediaCache = await caches.open(MEDIA_CACHE_NAME);
    await Promise.all(
      target.mediaUrls
        .filter((u) => !stillUsedMedia.has(u))
        .map((u) => mediaCache.delete(u))
    );
  } catch {
    // ignore
  }

  try {
    const tileCache = await caches.open(TILE_CACHE_NAME);
    await Promise.all(
      target.tileUrls
        .filter((u) => !stillUsedTiles.has(u))
        .map((u) => tileCache.delete(u))
    );
  } catch {
    // ignore
  }
}
