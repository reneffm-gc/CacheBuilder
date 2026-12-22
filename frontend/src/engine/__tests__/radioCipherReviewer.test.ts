import { describe, expect, it } from 'vitest';
import { createEmptyGame } from '../schema';
import { caesarShift, computeRadioSignalStrength, scrambleTransmissionText } from '../radioCipher';
import { buildReviewerHtml, buildReviewerPlainText, formatGcCoords } from '../reviewerDoc';

describe('radio, cipher wheel & reviewer docs', () => {
  it('computes realistic radio signal strength and de-garbles transmission', () => {
    expect(computeRadioSignalStrength(104.7, 104.7, 0.2)).toBe(1);
    expect(computeRadioSignalStrength(104.85, 104.7, 0.2)).toBe(1);
    const mid = computeRadioSignalStrength(106.0, 104.7, 0.2);
    expect(mid).toBeGreaterThan(0.2);
    expect(mid).toBeLessThan(0.8);
    expect(computeRadioSignalStrength(87.5, 104.7, 0.2)).toBe(0);

    const clear = 'Treffpunkt Alte Eiche Code 42';
    expect(scrambleTransmissionText(clear, 1)).toBe(clear);
    expect(scrambleTransmissionText(clear, 0)).not.toBe(clear);
    expect(scrambleTransmissionText(clear, 0).length).toBe(clear.length);
  });

  it('shifts Caesar cipher round-trip and preserves punctuation/umlauts', () => {
    const plain = 'Waldschatz 42! ÄÖÜ';
    const encrypted = caesarShift(plain, 7);
    expect(encrypted).not.toBe(plain);
    expect(encrypted).toContain('42! ÄÖÜ');
    expect(caesarShift(encrypted, -7)).toBe(plain);
    expect(caesarShift(plain, 26)).toBe(plain);
  });

  it('formats standard Geocaching coordinates correctly', () => {
    expect(formatGcCoords(51.3127, 9.4797)).toBe('N 51° 18.762 E 009° 28.782');
    expect(formatGcCoords(-33.8688, -151.2093)).toBe('S 33° 52.128 W 151° 12.558');
  });

  it('builds plain-text and XSS-safe HTML reviewer documentation including radio and cipher solutions', () => {
    const game = createEmptyGame('Test <Script> Cache');
    game.meta.defaultFinalCoordinates = 'N 51° 18.842 E 009° 29.415';
    game.zones = [
      {
        id: 'z1',
        name: 'Startzone',
        description: 'Bei der Eiche',
        shape: { type: 'circle', center: { lat: 51.3127, lng: 9.4797 }, radiusMeters: 30 },
        active: true,
        visible: true,
        showOnMap: true,
      },
    ];
    game.qrCodes = [
      { id: 'q1', label: 'Plakette', code: 'CB-9999', description: 'Hinten am Schild' },
    ];
    game.minigames = [
      {
        id: 'm1',
        name: 'Funk',
        prompt: 'Stelle ein',
        config: {
          type: 'radio',
          minFreqMhz: 87.5,
          maxFreqMhz: 108,
          targetFreqMhz: 104.7,
          toleranceMhz: 0.2,
          transmissionText: 'Code 123',
        },
      },
      {
        id: 'm2',
        name: 'Scheibe',
        prompt: 'Drehe',
        config: {
          type: 'cipher',
          plaintext: 'GEHEIM',
          shift: 5,
        },
      },
    ];

    const plain = buildReviewerPlainText(game, 'de', 'https://cachebuilder.de');
    expect(plain).toContain('N 51° 18.842 E 009° 29.415');
    expect(plain).toContain('Startzone');
    expect(plain).toContain('CB-9999');
    expect(plain).toContain('104.7 MHz');
    expect(plain).toContain('GEHEIM');

    const html = buildReviewerHtml(game, 'de', 'https://cachebuilder.de');
    expect(html).not.toContain('<Script>');
    expect(html).toContain('&lt;Script&gt;');
  });
});
