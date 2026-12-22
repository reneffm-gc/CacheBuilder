import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEmptyGame } from '../../engine/schema';
import {
  OFFLINE_GAMES_STORAGE_KEY,
  computeGameTileUrls,
  latLngToTile,
} from '../offlineManager';
import {
  OFFLINE_OUTBOX_STORAGE_KEY,
  enqueueOfflinePlayEvent,
  flushOfflinePlayEvents,
  getOfflineOutbox,
} from '../offlineQueue';
import { ApiGameRepository } from '../repository';

describe('Offline mode helpers', () => {
  const store = new Map<string, string>();
  const mockStorage: Storage = {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key) => store.get(key) ?? null,
    key: (index) => Array.from(store.keys())[index] ?? null,
    removeItem: (key) => {
      store.delete(key);
    },
    setItem: (key, value) => {
      store.set(key, value);
    },
  };

  beforeEach(() => {
    store.clear();
    vi.stubGlobal('localStorage', mockStorage);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('converts lat/lng coordinates to slippy map tile indices', () => {
    // Kassel (51.3127, 9.4797) at zoom 15
    const tile = latLngToTile(51.3127, 9.4797, 15);
    expect(tile.x).toBe(17246);
    expect(tile.y).toBe(10924);
  });

  it('computes deduplicated canonical OSM tile URLs and respects maxTiles and anchor', () => {
    const game = createEmptyGame('Tile-Test');
    game.zones = [
      {
        id: 'z1',
        name: 'Start',
        description: '',
        shape: {
          type: 'circle',
          center: { lat: 51.3127, lng: 9.4797 },
          radiusMeters: 40,
        },
        active: true,
        visible: true,
        showOnMap: true,
      },
    ];

    const urls = computeGameTileUrls(game, { maxTiles: 12, padMeters: 200 });
    expect(urls.length).toBeGreaterThan(0);
    expect(urls.length).toBeLessThanOrEqual(12);
    expect(urls[0]).toMatch(/^https:\/\/tile\.openstreetmap\.org\/15\/\d+\/\d+\.png$/);
    expect(new Set(urls).size).toBe(urls.length);

    const anchorUrls = computeGameTileUrls(
      { ...game, zones: [] },
      { anchor: { lat: 48.1351, lng: 11.582 }, zooms: [15], padMeters: 10, maxTiles: 4 }
    );
    const munichTile = latLngToTile(48.1351, 11.582, 15);
    expect(anchorUrls).toContain(
      `https://tile.openstreetmap.org/15/${munichTile.x}/${munichTile.y}.png`
    );
  });

  it('queues and flushes offline play events safely', async () => {
    enqueueOfflinePlayEvent('demo-cache', { type: 'start' });
    enqueueOfflinePlayEvent('demo-cache', {
      type: 'complete',
      completionCode: 'CB-ABCD-12',
      durationSeconds: 300,
    });
    expect(getOfflineOutbox()).toHaveLength(2);

    // Netzwerkfehler -> Queue bleibt erhalten
    vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new Error('offline')));
    vi.stubEnv('VITE_STORAGE_MODE', 'api');
    const sentFail = await flushOfflinePlayEvents('https://cachebuilder.de/api');
    expect(sentFail).toBe(0);
    expect(getOfflineOutbox()).toHaveLength(2);

    // Wieder online -> beide Events werden gesendet und geleert
    const okFetch = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal('fetch', okFetch);
    const sentOk = await flushOfflinePlayEvents('https://cachebuilder.de/api');
    expect(sentOk).toBe(2);
    expect(getOfflineOutbox()).toHaveLength(0);
    expect(localStorage.getItem(OFFLINE_OUTBOX_STORAGE_KEY)).toBeNull();
  });

  it('falls back to cached offline game JSON when network fails and queues events offline', async () => {
    const game = createEmptyGame('Offline-Fallback');
    localStorage.setItem(
      OFFLINE_GAMES_STORAGE_KEY,
      JSON.stringify({
        [game.id]: {
          game,
          savedAt: new Date().toISOString(),
          mediaCount: 0,
          tileCount: 0,
          mediaUrls: [],
          tileUrls: [],
        },
      })
    );

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const repo = new ApiGameRepository('https://cachebuilder.de/api');

    const loaded = await repo.getPublicGame(game.slug);
    expect(loaded?.id).toBe(game.id);

    await repo.recordPlayEvent(game.slug, {
      type: 'complete',
      completionCode: 'CB-OFFL-01',
      durationSeconds: 120,
    });
    expect(getOfflineOutbox()).toHaveLength(1);
    expect(getOfflineOutbox()[0].event.completionCode).toBe('CB-OFFL-01');
  });
});
