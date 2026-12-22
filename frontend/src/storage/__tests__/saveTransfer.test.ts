import { describe, expect, it } from 'vitest';
import { createDemoGame } from '../../engine/sampleGame';
import { startGame } from '../../engine/runtime';
import {
  buildBackupFilename,
  createBackupFileContent,
  decodeSaveState,
  encodeSaveState,
  extractSaveTokenFromHash,
  parseBackupFileText,
} from '../saveTransfer';

describe('saveTransfer (.cbb & QR token)', () => {
  it('encodes and decodes RuntimeState round-trip with all progress intact', async () => {
    const game = createDemoGame();
    const initial = startGame(game);
    const enriched = {
      ...initial,
      visitedZoneIds: ['zone_wegweiser'],
      inventoryItemIds: ['item_key'],
      scannedQrIds: ['qr_1'],
      lastInputAnswers: { input_1: '42' },
      solvedMinigameIds: ['mg_lock'],
      playAnywhereAnchor: { lat: 51.3127, lng: 9.4797 },
      notes: [
        {
          id: 'n1',
          title: 'Hinweis',
          text: 'Code 42 gemerkt',
          createdAt: '2026-12-22T01:00:00Z',
        },
      ],
      finishInfo: {
        title: 'Ziel',
        message: 'Geschafft!',
        finalCoordinates: 'N 51° 18.842 E 009° 29.415',
        completionCode: 'CB-7K3M-9P',
      },
    };

    const token = await encodeSaveState(enriched);
    expect(token).toMatch(/^CBS[01]-.+-[a-z0-9]{4}$/);

    const decoded = await decodeSaveState(token, game.id);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;

    expect(decoded.state.gameId).toBe(game.id);
    expect(decoded.state.visitedZoneIds).toEqual(['zone_wegweiser']);
    expect(decoded.state.inventoryItemIds).toEqual(['item_key']);
    expect(decoded.state.scannedQrIds).toEqual(['qr_1']);
    expect(decoded.state.lastInputAnswers).toEqual({ input_1: '42' });
    expect(decoded.state.solvedMinigameIds).toEqual(['mg_lock']);
    expect(decoded.state.playAnywhereAnchor).toEqual({ lat: 51.3127, lng: 9.4797 });
    expect(decoded.state.notes).toHaveLength(1);
    expect(decoded.state.notes[0].text).toBe('Code 42 gemerkt');
    expect(decoded.state.finishInfo?.completionCode).toBe('CB-7K3M-9P');
  });

  it('detects checksum mismatches and wrong game IDs', async () => {
    const game = createDemoGame();
    const state = startGame(game);
    const token = await encodeSaveState(state);

    const lastChar = token[token.length - 1];
    const tampered = token.slice(0, -1) + (lastChar === 'a' ? 'b' : 'a');
    const badCheck = await decodeSaveState(tampered, game.id);
    expect(badCheck).toEqual({ ok: false, error: 'checksum_mismatch' });

    const wrongGame = await decodeSaveState(token, 'other_game_id');
    expect(wrongGame).toEqual({ ok: false, error: 'wrong_game' });
  });

  it('builds readable .cbb backup filenames with local date and time', () => {
    const date = new Date(2026, 11, 22, 1, 37);
    expect(buildBackupFilename('Das Geheimnis der alten Eiche', date)).toBe(
      'das-geheimnis-der-alten-eiche_2026-12-22_01-37.cbb'
    );
    expect(buildBackupFilename('Über Stock & Stein!', date)).toBe(
      'ueber-stock-stein_2026-12-22_01-37.cbb'
    );
  });

  it('creates and parses .cbb backup files and rejects other games', async () => {
    const game = createDemoGame();
    const state = startGame(game);
    const content = await createBackupFileContent(game, state, '2026-12-22T01:37:00Z');

    const ok = await parseBackupFileText(content, game.id);
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.exportedAt).toBe('2026-12-22T01:37:00Z');
      expect(ok.state.gameId).toBe(game.id);
    }

    const wrong = await parseBackupFileText(content, 'different_game');
    expect(wrong).toEqual({ ok: false, error: 'wrong_game' });
  });

  it('extracts save tokens from URL hashes cleanly', () => {
    expect(extractSaveTokenFromHash('#save=CBS1-abc-1234')).toBe('CBS1-abc-1234');
    expect(extractSaveTokenFromHash('#foo=bar&save=CBS1-xyz-9999')).toBe('CBS1-xyz-9999');
    expect(extractSaveTokenFromHash('#other=1')).toBeNull();
    expect(extractSaveTokenFromHash('')).toBeNull();
  });

  it('compresses and decompresses large save states without stream deadlock', async () => {
    const game = createDemoGame();
    const initial = startGame(game);
    const largeNotes = Array.from({ length: 200 }, (_, i) => ({
      id: `note_${i}`,
      title: `Station ${i} Hinweis`,
      text: `Dies ist ein ausführlicher Notiztext Nummer ${i} mit Koordinaten und Rätsel-Code ABC-${i}.`,
      createdAt: '2026-12-22T01:45:00Z',
    }));

    const token = await encodeSaveState({ ...initial, notes: largeNotes });
    expect(token).toMatch(/^CBS[01]-.+-[a-z0-9]{4}$/);

    const decoded = await decodeSaveState(token, game.id);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.state.notes).toHaveLength(200);
    expect(decoded.state.notes[199].title).toBe('Station 199 Hinweis');
  });
});
